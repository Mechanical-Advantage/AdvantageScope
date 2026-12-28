# Copyright (c) 2021-2026 Littleton Robotics
# http://github.com/Mechanical-Advantage
#
# Use of this source code is governed by a BSD
# license that can be found in the LICENSE file
# at the root directory of this project.

import http.server
import mimetypes
import shutil
import socketserver
import os
import sys
import json
import time
import urllib
import gzip
import zipfile
import zlib

from multipart import parse_options_header, MultipartParser

PORT = 5808
API_VERSION = 1
ROOT = os.path.abspath("dist")
IS_SYSTEMCORE = hasattr(os, "uname") and os.uname().nodename == "robot"
EXTRA_ASSETS_PATH = "/home/systemcore/ascope_assets" if IS_SYSTEMCORE else os.path.abspath("ascope_assets")
BUNDLED_ASSETS_PATH = os.path.join(ROOT, "bundledAssets")
ALLOWED_LOG_SUFFIXES = [".wpilog", ".wpilogxz", ".rlog", ".log", ".hoot", ".revlog"]
ENABLE_FILESYSTEM_ACCESS = IS_SYSTEMCORE or "--enable-file-access" in sys.argv
WEBROOT = ""
GZIP_COMPRESS_LEVEL = 6
STREAM_GZIP_COMPRESS_LEVEL = 1
GZIP_MIN_SIZE = 1024
STREAM_CHUNK_SIZE = 65536
ACTIVE_MTIME_THRESHOLD_SEC = 5.0
LOAD_AVG_COMPRESSION_CUTOFF_RATIO = 1.5
UNCOMPRESSED_SUFFIXES = (".wpilogxz", ".png")


def _is_cpu_overloaded():
    """Returns True when the 1-minute system load average exceeds the compression cutoff."""
    try:
        load_1m = os.getloadavg()[0]
        cpu_count = os.cpu_count() or 1
        return load_1m > cpu_count * LOAD_AVG_COMPRESSION_CUTOFF_RATIO
    except (OSError, AttributeError):
        return False


def _get_open_write_files(folder_path):
    """Returns a set of real file paths inside folder_path currently open for writing (Linux /proc)."""
    open_files = set()
    if not os.path.isdir("/proc"):
        return open_files
    folder_real = os.path.realpath(folder_path)
    prefix = folder_real.rstrip(os.sep) + os.sep
    my_pid = str(os.getpid())
    try:
        proc_entries = os.listdir("/proc")
    except OSError:
        return open_files
    for pid in proc_entries:
        if not pid.isdigit() or pid == my_pid:
            continue
        fd_dir = f"/proc/{pid}/fd"
        try:
            fds = os.listdir(fd_dir)
        except OSError:
            continue
        for fd in fds:
            try:
                target = os.readlink(f"{fd_dir}/{fd}")
            except OSError:
                continue
            if not target.startswith(prefix):
                continue
            try:
                with open(f"/proc/{pid}/fdinfo/{fd}", "r") as info_file:
                    for line in info_file:
                        if line.startswith("flags:"):
                            flags = int(line.split(":", 1)[1].strip(), 8)
                            # O_WRONLY (1) or O_RDWR (2)
                            if (flags & 3) in (1, 2):
                                open_files.add(target)
                            break
            except (OSError, ValueError):
                continue
    return open_files


def _is_file_active(full_path, stat_result, open_write_files, now):
    """Checks whether a log file is currently open for writing or was modified very recently."""
    if open_write_files and os.path.realpath(full_path) in open_write_files:
        return True
    return (now - stat_result.st_mtime) < ACTIVE_MTIME_THRESHOLD_SEC


def _resolve_within(base_dir, *paths):
    """Resolves a path relative to base_dir and returns it only if it stays strictly within base_dir."""
    base_real = os.path.realpath(base_dir)
    target_real = os.path.realpath(os.path.join(base_real, *paths))
    try:
        if target_real != base_real and os.path.commonpath([base_real, target_real]) == base_real:
            return target_real
    except ValueError:
        pass
    return None


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _etag_matches(self, etag):
        """Checks whether an If-None-Match header matches the given ETag using weak comparison."""
        header = self.headers.get("If-None-Match")
        if not header:
            return False
        target = etag.removeprefix("W/")
        return any(t in ("*", target) for t in (raw.strip().removeprefix("W/") for raw in header.split(",")))

    def _send_response_with_compression(
        self,
        status_code,
        content_type,
        source_data,
        allow_gzip=True,
        cache_control="no-store",
        etag=None,
    ):
        """Sends a response, compressing it with gzip if appropriate."""
        use_gzip = (
            allow_gzip
            and len(source_data) >= GZIP_MIN_SIZE
            and "gzip" in self.headers.get("Accept-Encoding", "")
        )

        if use_gzip:
            data = gzip.compress(source_data, compresslevel=GZIP_COMPRESS_LEVEL)
        else:
            data = source_data

        self.send_response(status_code)
        self.send_header("Content-type", content_type)
        self.send_header("Content-Length", str(len(data)))
        if cache_control is not None:
            self.send_header("Cache-Control", cache_control)
        if etag is not None:
            self.send_header("ETag", etag)
        if allow_gzip:
            self.send_header("Vary", "Accept-Encoding")
        if use_gzip:
            self.send_header("Content-Encoding", "gzip")
        self.end_headers()

        self.wfile.write(data)

    def _send_file_response(self, status_code, content_type, filepath, cache_control="no-cache"):
        """Reads and sends a file response, handling conditional 304 responses when cacheable."""
        allow_gzip = not filepath.lower().endswith(UNCOMPRESSED_SUFFIXES)
        etag = None

        if cache_control != "no-store":
            try:
                stat = os.stat(filepath)
            except Exception as e:
                self.send_error(500, f"Error serving file: {e}")
                return
            etag = f'W/"{stat.st_mtime_ns:x}-{stat.st_size:x}"'
            if status_code == 200 and self._etag_matches(etag):
                self.send_response(304)
                self.send_header("Cache-Control", cache_control)
                self.send_header("ETag", etag)
                if allow_gzip:
                    self.send_header("Vary", "Accept-Encoding")
                self.end_headers()
                return

        try:
            with open(filepath, "rb") as f:
                file_content = f.read()
        except Exception as e:
            self.send_error(500, f"Error serving file: {e}")
            return

        self._send_response_with_compression(
            status_code,
            content_type,
            file_content,
            allow_gzip=allow_gzip,
            cache_control=cache_control,
            etag=etag,
        )

    def _stream_file_response(self, filepath, offset=0):
        """Streams a file response from disk in chunks with optional offset and streaming gzip."""
        try:
            stat = os.stat(filepath)
        except Exception as e:
            self.send_error(500, f"Error serving file: {e}")
            return

        file_size = stat.st_size
        if offset < 0 or offset > file_size:
            self.send_response(416)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        remaining = file_size - offset
        etag = f'W/"{stat.st_ino:x}-{stat.st_mtime_ns:x}-{stat.st_size:x}"'
        allow_gzip = not filepath.lower().endswith(UNCOMPRESSED_SUFFIXES)
        use_gzip = (
            allow_gzip
            and remaining >= GZIP_MIN_SIZE
            and "gzip" in self.headers.get("Accept-Encoding", "")
            and not _is_cpu_overloaded()
        )

        try:
            f = open(filepath, "rb")
        except Exception as e:
            self.send_error(500, f"Error serving file: {e}")
            return

        try:
            if offset > 0:
                f.seek(offset)

            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("ETag", etag)
            self.send_header("X-Uncompressed-Length", str(remaining))
            if allow_gzip:
                self.send_header("Vary", "Accept-Encoding")
            if use_gzip:
                self.send_header("Content-Encoding", "gzip")
                self.send_header("Transfer-Encoding", "chunked")
            else:
                self.send_header("Content-Length", str(remaining))
            self.end_headers()

            bytes_left = remaining
            if use_gzip:
                compressor = zlib.compressobj(level=STREAM_GZIP_COMPRESS_LEVEL, wbits=16 + zlib.MAX_WBITS)
                while bytes_left > 0:
                    chunk = f.read(min(STREAM_CHUNK_SIZE, bytes_left))
                    if not chunk:
                        break
                    bytes_left -= len(chunk)
                    compressed = compressor.compress(chunk)
                    if compressed:
                        self.wfile.write(f"{len(compressed):x}\r\n".encode("ascii"))
                        self.wfile.write(compressed)
                        self.wfile.write(b"\r\n")
                tail = compressor.flush()
                if tail:
                    self.wfile.write(f"{len(tail):x}\r\n".encode("ascii"))
                    self.wfile.write(tail)
                    self.wfile.write(b"\r\n")
                self.wfile.write(b"0\r\n\r\n")
            else:
                while bytes_left > 0:
                    chunk = f.read(min(STREAM_CHUNK_SIZE, bytes_left))
                    if not chunk:
                        break
                    bytes_left -= len(chunk)
                    self.wfile.write(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            f.close()

    def do_GET(self):
        request = urllib.parse.urlparse(self.path)
        query = urllib.parse.parse_qs(request.query)

        # Don't serve directly since all assets are available under "/assets"
        if request.path.startswith(WEBROOT + "/bundledAssets"):
            self.send_error(404, f"File not found: {request.path}")

        # Serve server API version
        elif request.path == WEBROOT + "/version":
            json_string = json.dumps({"version": API_VERSION}, separators=(",", ":"))
            self._send_response_with_compression(
                200, "application/json", json_string.encode("utf-8"), allow_gzip=False, cache_control="no-store"
            )

        # Serve list of asset files
        elif request.path == WEBROOT + "/assets" or request.path == WEBROOT + "/assets/":
            asset_file_list = {}
            for root in [BUNDLED_ASSETS_PATH, EXTRA_ASSETS_PATH]:
                for dirpath, _, filenames in os.walk(root):
                    for filename in filenames:
                        if not filename.startswith("."):
                            path = os.path.join(dirpath, filename)
                            contents = None
                            if filename == "config.json":
                                try:
                                    with open(path, "r") as f:
                                        contents = json.load(f)
                                except:
                                    pass
                            asset_file_list[os.path.relpath(path, root)] = contents
            json_string = json.dumps(asset_file_list, separators=(',', ':'))
            self._send_response_with_compression(200, "application/json", json_string.encode('utf-8'))

        # Serve asset files (bundled or extra)
        elif request.path.startswith(WEBROOT + "/assets/"):
            asset_path = urllib.parse.unquote(request.path[len(WEBROOT + "/assets/"):])
            for base_dir in [EXTRA_ASSETS_PATH, BUNDLED_ASSETS_PATH]:
                path = _resolve_within(base_dir, asset_path)
                if path and os.path.isfile(path):
                    mimetype, _ = mimetypes.guess_type(path)
                    if not mimetype:
                        mimetype = 'application/octet-stream'
                    self._send_file_response(200, mimetype, path)
                    return
            self.send_error(404, f"File not found: {request.path}")

        # Serve list of logs
        elif request.path == WEBROOT + "/logs" or request.path == WEBROOT + "/logs/":
            files = []
            disk_space = None
            if ENABLE_FILESYSTEM_ACCESS:
                if "folder" in query and len(query["folder"]) > 0:
                    folder_path = query["folder"][0]
                    if not os.path.exists(folder_path) or not os.path.isdir(folder_path):
                        self.send_error(404, "Requested folder does not exist")
                        return
                    open_write_files = _get_open_write_files(folder_path)
                    now = time.time()
                    try:
                        entries = os.listdir(folder_path)
                    except OSError as e:
                        self.send_error(500, f"Failed to read folder: {e}")
                        return
                    for filename in entries:
                        if filename.startswith("."):
                            continue
                        entry_path = os.path.join(folder_path, filename)
                        try:
                            if os.path.isdir(entry_path):
                                total_size = 0
                                max_mtime = 0.0
                                folder_active = False
                                sub_files = []
                                try:
                                    for subname in os.listdir(entry_path):
                                        if subname.startswith("."):
                                            continue
                                        sub_path = os.path.join(entry_path, subname)
                                        if os.path.isdir(sub_path):
                                            continue
                                        try:
                                            sub_stat = os.stat(sub_path)
                                        except OSError:
                                            continue
                                        total_size += sub_stat.st_size
                                        if sub_stat.st_mtime > max_mtime:
                                            max_mtime = sub_stat.st_mtime
                                        if _is_file_active(sub_path, sub_stat, open_write_files, now):
                                            folder_active = True
                                        sub_files.append({"name": subname, "size": sub_stat.st_size})
                                except OSError:
                                    pass
                                files.append({
                                    "name": filename,
                                    "size": total_size,
                                    "isFolder": True,
                                    "active": folder_active,
                                    "mtime": max_mtime,
                                    "subFiles": sub_files,
                                })
                            elif any(filename.endswith(suffix) for suffix in ALLOWED_LOG_SUFFIXES):
                                st = os.stat(entry_path)
                                files.append({
                                    "name": filename,
                                    "size": st.st_size,
                                    "isFolder": False,
                                    "active": _is_file_active(entry_path, st, open_write_files, now),
                                    "mtime": st.st_mtime,
                                })
                        except OSError:
                            continue
                    try:
                        usage = shutil.disk_usage(folder_path)
                        disk_space = {"total": usage.total, "used": usage.used, "free": usage.free}
                    except OSError:
                        disk_space = None
            json_string = json.dumps({"files": files, "diskSpace": disk_space}, separators=(",", ":"))
            self._send_response_with_compression(200, "application/json", json_string.encode("utf-8"))

        # Serve log file (supports nested paths for folder-based logs and ?offset= for resume)
        elif request.path.startswith(WEBROOT + "/logs/"):
            if ENABLE_FILESYSTEM_ACCESS and "folder" in query and len(query["folder"]) > 0:
                rel_path = urllib.parse.unquote(request.path[len(WEBROOT + "/logs/"):])
                is_nested = "/" in rel_path
                filename_only = os.path.basename(rel_path)
                allowed = (
                    (is_nested and not filename_only.startswith("."))
                    or any(rel_path.endswith(suffix) for suffix in ALLOWED_LOG_SUFFIXES)
                )
                if allowed:
                    full_path = os.path.join(query["folder"][0], rel_path)
                    if os.path.isfile(full_path):
                        offset = 0
                        if "offset" in query and len(query["offset"]) > 0:
                            try:
                                offset = int(query["offset"][0])
                            except ValueError:
                                self.send_error(400, "Invalid offset parameter")
                                return
                        self._stream_file_response(full_path, offset=offset)
                        return
            self.send_error(404, f"File not found: {request.path}")

        # Serve everything else
        else:
            filepath = self.translate_path(self.path.removeprefix(WEBROOT))
            if os.path.isdir(filepath):
                index_path = os.path.join(filepath, "index.html")
                if os.path.exists(index_path):
                    filepath = index_path
                else:
                    self.send_error(404, f"File not found: {self.path}")
                    return

            if os.path.exists(filepath) and os.path.isfile(filepath):
                mimetype, _ = mimetypes.guess_type(filepath)
                if not mimetype:
                    mimetype = "application/octet-stream"
                cache_control = "no-store" if request.path == WEBROOT + "/build.json" else "no-cache"
                self._send_file_response(200, mimetype, filepath, cache_control=cache_control)
            else:
                self.send_error(404, f"File not found: {self.path}")

    def do_POST(self):
        request = urllib.parse.urlparse(self.path)
        if request.path.startswith(WEBROOT + "/uploadAsset") & ENABLE_FILESYSTEM_ACCESS:
            content_type, options = parse_options_header(self.headers.get("Content-Type", ""))

            if content_type == "multipart/form-data" and 'boundary' in options:
                stream = self.rfile
                boundary = options["boundary"]
                parser = MultipartParser(stream, boundary, content_length=int(self.headers.get("Content-Length", -1)))

                for part in parser:
                    if part.filename:
                        filename = os.path.basename(part.filename.replace("\\", "/"))
                        if not filename.lower().endswith(".zip"):
                            self.send_response(400, "Uploaded asset must be a zip")
                            self.send_header("Content-Length", "0")
                            self.end_headers()
                            continue

                        stem = filename[:-len(".zip")]
                        temp_path = os.path.join(EXTRA_ASSETS_PATH, "AS_TEMP")
                        asset_zip = _resolve_within(EXTRA_ASSETS_PATH, filename)
                        asset_path = _resolve_within(temp_path, stem) if stem and not filename.startswith(".") else None
                        if not asset_zip or not asset_path:
                            self.send_response(400, "Invalid asset filename")
                            self.send_header("Content-Length", "0")
                            self.end_headers()
                            continue

                        try:
                            part.save_as(asset_zip)
                            with zipfile.ZipFile(asset_zip, "r") as zip_ref:
                                zip_ref.extractall(asset_path)
                            os.remove(asset_zip)

                            # recursively extract .zips
                            for dirpath, _, filenames in os.walk(asset_path):
                                for nested_filename in filenames:
                                    if nested_filename.lower().endswith(".zip") and len(nested_filename) > 4:
                                        nested_zip = os.path.join(dirpath, nested_filename)
                                        nested_dest = _resolve_within(dirpath, nested_filename[:-4])
                                        if nested_dest:
                                            with zipfile.ZipFile(nested_zip, "r") as zip_ref:
                                                zip_ref.extractall(nested_dest)
                                            os.remove(nested_zip)

                            # find config folders
                            for dirpath, _, filenames in os.walk(asset_path):
                                for asset_filename in filenames:
                                    if asset_filename == "config.json":
                                        # recursively copy the parent directory to extra assets, overwriting existing files
                                        dirname = os.path.basename(dirpath)
                                        dest_dir = _resolve_within(EXTRA_ASSETS_PATH, dirname)
                                        if dest_dir and dirname != "AS_TEMP":
                                            shutil.copytree(dirpath, dest_dir, dirs_exist_ok=True)
                        finally:
                            if os.path.exists(asset_zip):
                                os.remove(asset_zip)
                            if os.path.exists(temp_path):
                                shutil.rmtree(temp_path)

                        self.send_response(200)
                        self.send_header("Content-Length", "0")
                        self.end_headers()

                # Free up resources after use
                for part in parser.parts():
                    part.close()
        else:
            self.send_response(404)
            self.send_header("Content-Length", "0")
            self.end_headers()


if __name__ == "__main__":
    # Lower process priority on Linux so robot processes always take precedence
    if sys.platform.startswith("linux"):
        try:
            os.nice(10)
        except OSError:
            pass

    # Create extra assets folder
    if not os.path.exists(EXTRA_ASSETS_PATH):
        os.mkdir(EXTRA_ASSETS_PATH)
        print(f"Created folder for extra assets: {EXTRA_ASSETS_PATH}")

    # Warn if filesystem access disabled
    if not ENABLE_FILESYSTEM_ACCESS:
        print("Log downloads and custom asset uploads are currently disabled. Pass \"--enable-file-access\" to override.\nWARNING: When enabled, AdvantageScope Lite provides unrestricted access to all log files on the host filesystem and upload access to the ascope_assets folder.\n")

    # Start server
    os.chdir(ROOT)
    httpd = socketserver.ThreadingTCPServer(("", PORT), Handler, bind_and_activate=False)
    httpd.allow_reuse_address = True
    httpd.daemon_threads = True
    print(f"Serving AdvantageScope Lite on port {PORT}: http://localhost:{PORT}{WEBROOT}")
    try:
        httpd.server_bind()
        httpd.server_activate()
        httpd.serve_forever()
    except KeyboardInterrupt:
        httpd.shutdown()
        httpd.server_close()
        print("\nServer stopped")
