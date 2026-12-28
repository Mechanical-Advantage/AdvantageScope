// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { BrowserWindow, dialog, NativeImage } from "electron";
import fs from "fs";
import http from "http";
import path from "path";
import { Client, FileEntry, Stats } from "ssh2";
import zlib from "zlib";
import NamedMessage from "../../shared/NamedMessage";
import {
  DOWNLOAD_CONNECT_TIMEOUT_MS,
  DOWNLOAD_HTTP_CONCURRENCY,
  DOWNLOAD_HTTP_PORT,
  DOWNLOAD_HTTP_PROBE_TIMEOUT_MS,
  DOWNLOAD_HTTP_RESUME_RETRIES,
  DOWNLOAD_REFRESH_INTERVAL_MS,
  DOWNLOAD_RETRY_DELAY_MS,
  DOWNLOAD_ROBORIO_PASSWORD,
  DOWNLOAD_ROBORIO_USERNAME,
  DOWNLOAD_SYSTEMCORE_PASSWORD,
  DOWNLOAD_SYSTEMCORE_USERNAME
} from "./ElectronConstants";

export interface DownloadFileEntry {
  name: string;
  size: number;
  isFolder: boolean;
  active?: boolean;
  mtime?: number;
  subFiles?: { name: string; size: number }[];
}

export interface DiskSpaceInfo {
  total: number;
  used: number;
  free: number;
}

export interface DownloadManagerCallbacks {
  getWindow: () => BrowserWindow | null;
  sendMessage: (name: string, data?: any) => void;
  openFile: (filePath: string) => void;
  t: (key: string, options?: any) => string;
  windowIcon?: string | NativeImage;
}

interface DownloadTask {
  remote: string;
  local: string;
  size: number;
}

/** Extracts the inode prefix from a weak ETag like W/"<ino>-<mtime>-<size>". */
function extractEtagInode(etag: string | undefined): string | null {
  if (!etag) return null;
  const match = etag.match(/^(?:W\/)?"([0-9a-fA-F]+)-/);
  return match ? match[1] : null;
}

/** URL-encodes each path segment individually while preserving "/" separators. */
function encodeRelativePath(relPath: string): string {
  return relPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

/** Manages log listing and downloading over HTTP (Systemcore) with automatic SFTP fallback. */
export class DownloadManager {
  private callbacks: DownloadManagerCallbacks;
  private transport: "http" | "sftp" | null = null;
  private address = "";
  private remotePath = "";

  // Shared timers
  private retryTimeout: NodeJS.Timeout | null = null;
  private refreshInterval: NodeJS.Timeout | null = null;

  // HTTP state
  private httpAgent: http.Agent | null = null;
  private sessionAbort: AbortController | null = null;
  private downloadAbort: AbortController | null = null;
  private activePartFiles: Set<string> = new Set();
  private fileListCache: Map<string, DownloadFileEntry> = new Map();

  // SFTP fallback state
  private sftpClient: Client | null = null;
  private sftpDevice: "systemcore" | "roborio" = "systemcore";
  private sftpAuthFailedOnce = false;
  private sftpFileSizeCache: { [id: string]: number } = {};

  constructor(callbacks: DownloadManagerCallbacks) {
    this.callbacks = callbacks;
  }

  /** Processes a message from the download window. */
  handleMessage(message: NamedMessage) {
    const win = this.callbacks.getWindow();
    if (!win || win.isDestroyed()) return;

    switch (message.name) {
      case "start":
        this.address = message.data.address;
        this.remotePath = message.data.path;
        if (!this.remotePath.endsWith("/")) this.remotePath += "/";
        this.start();
        break;

      case "close":
        win.destroy();
        this.stop();
        break;

      case "save":
        this.save(message.data);
        break;
    }
  }

  /** Stops all active connections, polling intervals, and in-flight downloads. */
  stop() {
    if (this.retryTimeout) {
      clearTimeout(this.retryTimeout);
      this.retryTimeout = null;
    }
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
      this.refreshInterval = null;
    }

    // Abort HTTP activity and clean up any incomplete .part files
    this.sessionAbort?.abort();
    this.sessionAbort = null;
    this.downloadAbort?.abort();
    this.downloadAbort = null;
    this.httpAgent?.destroy();
    this.httpAgent = null;
    this.cleanupPartFiles();
    this.fileListCache.clear();

    // Tear down SFTP
    this.sftpClient?.end();
    this.sftpClient = null;
    this.sftpDevice = "systemcore";
    this.sftpAuthFailedOnce = false;
    this.sftpFileSizeCache = {};
    this.transport = null;
  }

  /** Starts connecting by probing the Systemcore HTTP server first, falling back to SFTP. */
  private start() {
    this.stop();
    const sessionAbort = new AbortController();
    this.sessionAbort = sessionAbort;

    this.probeHttpServer(sessionAbort.signal).then((supported) => {
      if (sessionAbort.signal.aborted) return;
      if (supported) {
        this.transport = "http";
        this.httpAgent = new http.Agent({
          keepAlive: true,
          maxSockets: DOWNLOAD_HTTP_CONCURRENCY + 2
        });
        this.startHttpPolling(sessionAbort.signal);
      } else {
        this.transport = "sftp";
        this.callbacks.sendMessage("set-disk-space", null);
        this.startSftp();
      }
    });
  }

  /** Probes GET /version on port 5808 to check if the enhanced HTTP download server is available. */
  private probeHttpServer(signal: AbortSignal): Promise<boolean> {
    return new Promise((resolve) => {
      if (signal.aborted) {
        resolve(false);
        return;
      }

      let settled = false;
      const finish = (result: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        signal.removeEventListener("abort", onAbort);
        resolve(result);
      };

      const req = http.request(
        {
          hostname: this.address,
          port: DOWNLOAD_HTTP_PORT,
          family: 4,
          path: "/version",
          method: "GET",
          headers: { Accept: "application/json" }
        },
        (res) => {
          if (res.statusCode !== 200) {
            res.resume();
            finish(false);
            return;
          }
          const chunks: Buffer[] = [];
          res.on("data", (chunk: Buffer) => chunks.push(chunk));
          res.on("end", () => {
            try {
              const data = JSON.parse(Buffer.concat(chunks).toString("utf-8"));
              finish(typeof data?.version === "number" && data.version >= 1);
            } catch {
              finish(false);
            }
          });
          res.on("error", () => finish(false));
        }
      );

      const onAbort = () => {
        req.destroy();
        finish(false);
      };
      signal.addEventListener("abort", onAbort, { once: true });

      const timeout = setTimeout(() => {
        req.destroy();
        finish(false);
      }, DOWNLOAD_HTTP_PROBE_TIMEOUT_MS);

      req.on("error", () => finish(false));
      req.end();
    });
  }

  /** Starts periodic HTTP directory polling. */
  private startHttpPolling(signal: AbortSignal) {
    const poll = () => {
      if (signal.aborted) return;
      this.fetchHttpList(signal)
        .then(({ files, diskSpace }) => {
          if (signal.aborted) return;
          const win = this.callbacks.getWindow();
          if (!win || win.isDestroyed()) return;

          this.fileListCache.clear();
          files.forEach((file) => this.fileListCache.set(file.name, file));

          this.callbacks.sendMessage(
            "set-list",
            files.map((file) => ({
              name: file.name,
              size: file.size,
              isFolder: file.isFolder,
              active: Boolean(file.active)
            }))
          );
          this.callbacks.sendMessage("set-disk-space", diskSpace);
        })
        .catch((err: Error) => {
          if (signal.aborted) return;
          this.handleError(err.message);
        });
    };

    this.refreshInterval = setInterval(poll, DOWNLOAD_REFRESH_INTERVAL_MS);
    poll();
  }

  /** Fetches the log listing and disk space from lite_server.py. */
  private fetchHttpList(signal: AbortSignal): Promise<{ files: DownloadFileEntry[]; diskSpace: DiskSpaceInfo | null }> {
    return new Promise((resolve, reject) => {
      const folderQuery = this.remotePath.length > 1 ? this.remotePath.replace(/\/+$/, "") : this.remotePath;
      const req = http.request(
        {
          hostname: this.address,
          port: DOWNLOAD_HTTP_PORT,
          family: 4,
          path: `/logs?folder=${encodeURIComponent(folderQuery)}`,
          method: "GET",
          agent: this.httpAgent ?? undefined,
          headers: { "Accept-Encoding": "gzip" }
        },
        (res) => {
          if (res.statusCode === 404) {
            res.resume();
            reject(new Error("No such file"));
            return;
          }
          if (res.statusCode !== 200) {
            res.resume();
            reject(new Error(res.statusMessage || `HTTP ${res.statusCode}`));
            return;
          }

          const stream = res.headers["content-encoding"] === "gzip" ? res.pipe(zlib.createGunzip()) : res;
          const chunks: Buffer[] = [];
          stream.on("data", (chunk: Buffer) => chunks.push(chunk));
          stream.on("end", () => {
            try {
              const parsed = JSON.parse(Buffer.concat(chunks).toString("utf-8"));
              if (Array.isArray(parsed)) {
                resolve({
                  files: parsed.map((item) => ({
                    name: item.name,
                    size: item.size,
                    isFolder: Boolean(item.isFolder),
                    active: Boolean(item.active)
                  })),
                  diskSpace: null
                });
              } else {
                resolve({
                  files: Array.isArray(parsed.files) ? parsed.files : [],
                  diskSpace: parsed.diskSpace ?? null
                });
              }
            } catch (e) {
              reject(e instanceof Error ? e : new Error("Invalid response"));
            }
          });
          stream.on("error", (err) => reject(err));
        }
      );

      const onAbort = () => {
        req.destroy();
        reject(new Error("Aborted"));
      };
      signal.addEventListener("abort", onAbort, { once: true });

      const timeout = setTimeout(() => {
        req.destroy();
        reject(new Error("Fetch failed"));
      }, DOWNLOAD_CONNECT_TIMEOUT_MS);

      req.on("close", () => {
        clearTimeout(timeout);
        signal.removeEventListener("abort", onAbort);
      });
      req.on("error", (err: NodeJS.ErrnoException) => {
        if (err.code === "ENOTFOUND") {
          reject(new Error(`ENOTFOUND ${this.address}`));
        } else {
          reject(new Error("Fetch failed"));
        }
      });
      req.end();
    });
  }

  /** Starts an SSH/SFTP connection (fallback for roboRIO and older Systemcore images). */
  private startSftp() {
    if (this.retryTimeout) clearTimeout(this.retryTimeout);
    if (this.refreshInterval) clearInterval(this.refreshInterval);
    this.sftpClient?.end();
    this.sftpFileSizeCache = {};
    this.sftpClient = new Client()
      .once("ready", () => {
        this.sftpAuthFailedOnce = false;
        this.sftpClient?.sftp((error, sftp) => {
          if (error) {
            this.handleError(error.message);
          } else {
            const readFiles = () => {
              sftp.readdir(this.remotePath, async (error, list) => {
                if (error) {
                  this.handleError(error.message);
                } else {
                  const filesAndFolders = list.filter(
                    (file) =>
                      !file.filename.startsWith(".") &&
                      ((file.attrs as Stats).isDirectory() ||
                        file.filename.endsWith(".rlog") ||
                        file.filename.endsWith(".wpilog") ||
                        file.filename.endsWith(".wpilogxz") ||
                        file.filename.endsWith(".revlog") ||
                        file.filename.endsWith(".hoot"))
                  );
                  const listData: { name: string; size: number; isFolder: boolean }[] = [];
                  for (const file of filesAndFolders) {
                    if ((file.attrs as Stats).isDirectory()) {
                      let totalSize = 0;
                      try {
                        const subFiles = await new Promise<FileEntry[] | undefined>((resolve) => {
                          sftp.readdir(this.remotePath + file.filename, (err, subList) => {
                            if (err) resolve(undefined);
                            else resolve(subList);
                          });
                        });
                        if (subFiles) {
                          subFiles.forEach((subFile) => {
                            if (!(subFile.attrs as Stats).isDirectory() && !subFile.filename.startsWith(".")) {
                              totalSize += subFile.attrs.size;
                            }
                          });
                        }
                      } catch {}
                      listData.push({ name: file.filename, size: totalSize, isFolder: true });
                    } else {
                      listData.push({ name: file.filename, size: file.attrs.size, isFolder: false });
                    }
                  }

                  const win = this.callbacks.getWindow();
                  if (win && !win.isDestroyed()) {
                    this.callbacks.sendMessage("set-list", listData);
                  }

                  listData.forEach((file) => {
                    this.sftpFileSizeCache[file.name] = file.size;
                  });
                }
              });
            };

            this.refreshInterval = setInterval(readFiles, DOWNLOAD_REFRESH_INTERVAL_MS);
            readFiles();
          }
        });
      })
      .on("error", (error) => {
        this.sftpDevice = this.sftpDevice === "systemcore" ? "roborio" : "systemcore";
        if (this.sftpAuthFailedOnce) {
          this.sftpAuthFailedOnce = false;
          this.handleError(error.message);
        } else {
          this.sftpAuthFailedOnce = true;
          if (this.refreshInterval) clearInterval(this.refreshInterval);
          this.startSftp();
        }
      })
      .connect({
        host: this.address,
        port: 22,
        forceIPv4: true,
        readyTimeout: DOWNLOAD_CONNECT_TIMEOUT_MS,
        username: this.sftpDevice === "systemcore" ? DOWNLOAD_SYSTEMCORE_USERNAME : DOWNLOAD_ROBORIO_USERNAME,
        password: this.sftpDevice === "systemcore" ? DOWNLOAD_SYSTEMCORE_PASSWORD : DOWNLOAD_ROBORIO_PASSWORD
      });
  }

  /** Reports an error to the download window and schedules a reconnect attempt. */
  private handleError(errorMessage: string) {
    const win = this.callbacks.getWindow();
    if (!win || win.isDestroyed()) return;
    this.sftpDevice = "systemcore";
    this.sftpAuthFailedOnce = false;
    this.callbacks.sendMessage("show-error", errorMessage);
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
      this.refreshInterval = null;
    }
    if (this.retryTimeout) clearTimeout(this.retryTimeout);
    this.retryTimeout = setTimeout(() => this.start(), DOWNLOAD_RETRY_DELAY_MS);
  }

  /** Guides the user through saving a set of selected files or folders. */
  private save(files: string[]) {
    const win = this.callbacks.getWindow();
    if (!win || win.isDestroyed() || files.length === 0) return;

    const firstEntry = this.fileListCache.get(files[0]);
    const firstExtension = path.extname(files[0]);
    const isSingleFile = files.length === 1 && firstExtension !== "" && !firstEntry?.isFolder;

    let selectPromise;
    if (!isSingleFile) {
      selectPromise = dialog.showOpenDialog(win, {
        title: this.callbacks.t("main.logs.downloadFolderTitle"),
        buttonLabel: this.callbacks.t("main.buttons.save"),
        properties: ["openDirectory", "createDirectory", "dontAddToRecent"]
      });
    } else {
      const extension = firstExtension.slice(1);
      let name = "";
      switch (extension) {
        case "wpilog":
          name = this.callbacks.t("main.logs.extensionWpilog");
          break;
        case "wpilogxz":
          name = this.callbacks.t("main.logs.extensionWpilogxz");
          break;
        case "rlog":
          name = this.callbacks.t("main.logs.extensionRlog");
          break;
        case "hoot":
          name = this.callbacks.t("main.logs.extensionHoot");
          break;
        case "revlog":
          name = this.callbacks.t("main.logs.extensionRevlog");
          break;
      }
      selectPromise = dialog.showSaveDialog(win, {
        title: this.callbacks.t("main.logs.downloadFileTitle"),
        defaultPath: files[0],
        properties: ["createDirectory", "showOverwriteConfirmation", "dontAddToRecent"],
        filters: [{ name: name, extensions: [extension] }]
      });
    }

    selectPromise.then((response) => {
      if (response.canceled) return;
      const savePath = !isSingleFile
        ? (response as Electron.OpenDialogReturnValue).filePaths[0]
        : ((response as Electron.SaveDialogReturnValue).filePath as string);
      if (!savePath) return;

      if (this.transport === "http") {
        this.saveHttp(files, savePath, isSingleFile);
      } else {
        this.saveSftp(files, savePath, isSingleFile);
      }
    });
  }

  /** Downloads files over HTTP with bounded concurrency, streaming gzip, and automatic resume. */
  private async saveHttp(files: string[], savePath: string, isSingleFile: boolean) {
    this.downloadAbort?.abort();
    const abortController = new AbortController();
    this.downloadAbort = abortController;

    this.callbacks.sendMessage("set-progress", 0);

    // Build download task list
    const downloadTasks: DownloadTask[] = [];
    if (isSingleFile) {
      const entry = this.fileListCache.get(files[0]);
      downloadTasks.push({
        remote: files[0],
        local: savePath,
        size: entry?.size ?? 0
      });
    } else {
      for (const file of files) {
        const entry = this.fileListCache.get(file);
        if (entry?.isFolder || path.extname(file) === "") {
          const localFolderPath = path.join(savePath, file);
          if (!fs.existsSync(localFolderPath)) {
            fs.mkdirSync(localFolderPath, { recursive: true });
          }
          const subFiles = entry?.subFiles ?? [];
          for (const subFile of subFiles) {
            downloadTasks.push({
              remote: `${file}/${subFile.name}`,
              local: path.join(localFolderPath, subFile.name),
              size: subFile.size
            });
          }
        } else {
          downloadTasks.push({
            remote: file,
            local: path.join(savePath, file),
            size: entry?.size ?? 0
          });
        }
      }
    }

    // Filter out already-downloaded files (multi-file mode)
    const totalCount = downloadTasks.length;
    let skipCount = 0;
    const tasksToDownload: { task: DownloadTask; index: number }[] = [];
    const allSizesTransferred: number[] = new Array(downloadTasks.length).fill(0);
    const allSizesTotal: number[] = downloadTasks.map((t) => t.size);

    for (let i = 0; i < downloadTasks.length; i++) {
      const task = downloadTasks[i];
      let shouldSkip = false;
      if (!isSingleFile) {
        try {
          if (fs.existsSync(task.local) && fs.statSync(task.local).size >= task.size) {
            shouldSkip = true;
          }
        } catch {}
      }
      if (shouldSkip) {
        skipCount++;
        allSizesTotal[i] = 0;
      } else {
        tasksToDownload.push({ task, index: i });
      }
    }

    if (tasksToDownload.length === 0) {
      this.callbacks.sendMessage("show-alert", this.callbacks.t("download.alertNoNewLogs"));
      return;
    }

    const reportProgress = () => {
      if (abortController.signal.aborted) return;
      const win = this.callbacks.getWindow();
      if (!win || win.isDestroyed()) return;
      const current = allSizesTransferred.reduce((a, b) => a + b, 0);
      const total = allSizesTotal.reduce((a, b) => a + b, 0);
      this.callbacks.sendMessage("set-progress", { current, total });
    };

    // Bounded worker pool (DOWNLOAD_HTTP_CONCURRENCY = 4)
    let nextQueueIndex = 0;
    let firstError: Error | null = null;
    const workerCount = Math.min(DOWNLOAD_HTTP_CONCURRENCY, tasksToDownload.length);

    const runWorker = async () => {
      while (!abortController.signal.aborted && firstError === null) {
        const currentPos = nextQueueIndex++;
        if (currentPos >= tasksToDownload.length) return;
        const { task, index } = tasksToDownload[currentPos];
        try {
          await this.downloadSingleFileHttp(
            task,
            (transferred, knownTotal) => {
              allSizesTransferred[index] = transferred;
              if (knownTotal > allSizesTotal[index]) {
                allSizesTotal[index] = knownTotal;
              }
              reportProgress();
            },
            abortController.signal
          );
        } catch (err) {
          if (!abortController.signal.aborted) {
            firstError = err instanceof Error ? err : new Error(String(err));
            abortController.abort();
          }
          return;
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

    if (firstError !== null) {
      this.handleError((firstError as Error).message);
      return;
    }
    if (abortController.signal.aborted) return;

    const win = this.callbacks.getWindow();
    if (!win || win.isDestroyed()) return;

    this.callbacks.sendMessage("set-progress", 1);
    if (isSingleFile) {
      dialog
        .showMessageBox(win, {
          type: "question",
          message: this.callbacks.t("main.logs.openQuery"),
          detail: this.callbacks.t("main.logs.openDetail", { name: path.basename(savePath) }),
          icon: this.callbacks.windowIcon,
          buttons: [this.callbacks.t("main.buttons.open"), this.callbacks.t("main.buttons.skip")],
          defaultId: 0
        })
        .then((result) => {
          if (result.response === 0) {
            this.callbacks.getWindow()?.destroy();
            this.stop();
            this.callbacks.openFile(savePath);
          }
        });
    } else {
      const newCount = totalCount - skipCount;
      const message =
        skipCount > 0
          ? this.callbacks.t("download.alertSavedSkipped", { count: newCount, skipped: skipCount, path: savePath })
          : this.callbacks.t("download.alertSaved", { count: totalCount, path: savePath });
      this.callbacks.sendMessage("show-alert", message);
    }
  }

  /** Streams a single file over HTTP into a .part file with automatic ?offset= resume on transient errors. */
  private async downloadSingleFileHttp(
    task: DownloadTask,
    onProgress: (transferred: number, total: number) => void,
    signal: AbortSignal
  ): Promise<void> {
    const partPath = task.local + ".part";
    this.activePartFiles.add(partPath);

    let bytesWritten = 0;
    let expectedInode: string | null = null;
    let totalSize = task.size;

    const folderQuery = this.remotePath.length > 1 ? this.remotePath.replace(/\/+$/, "") : this.remotePath;
    const encodedRelPath = encodeRelativePath(task.remote);

    try {
      for (let attempt = 0; attempt <= DOWNLOAD_HTTP_RESUME_RETRIES; attempt++) {
        if (signal.aborted) throw new Error("Aborted");

        const result = await new Promise<"done" | "restart" | Error>((resolve) => {
          const offset = bytesWritten;
          const reqPath =
            `/logs/${encodedRelPath}?folder=${encodeURIComponent(folderQuery)}` +
            (offset > 0 ? `&offset=${offset}` : "");

          let finished = false;
          const finish = (value: "done" | "restart" | Error) => {
            if (finished) return;
            finished = true;
            signal.removeEventListener("abort", onAbort);
            resolve(value);
          };

          let writeStream: fs.WriteStream | null = null;
          let gunzip: zlib.Gunzip | null = null;

          const req = http.request(
            {
              hostname: this.address,
              port: DOWNLOAD_HTTP_PORT,
              family: 4,
              path: reqPath,
              method: "GET",
              agent: this.httpAgent ?? undefined,
              headers: { "Accept-Encoding": "gzip" }
            },
            (res) => {
              if (res.statusCode === 416) {
                res.resume();
                finish("restart");
                return;
              }
              if (res.statusCode !== 200) {
                res.resume();
                finish(new Error(res.statusMessage || `HTTP ${res.statusCode}`));
                return;
              }

              const inode = extractEtagInode(res.headers.etag);
              if (offset > 0 && expectedInode !== null && inode !== null && inode !== expectedInode) {
                // File was replaced on the server; restart cleanly from byte 0
                res.resume();
                finish("restart");
                return;
              }
              if (inode !== null) expectedInode = inode;

              const uncompressedHeader = res.headers["x-uncompressed-length"] ?? res.headers["content-length"];
              if (typeof uncompressedHeader === "string") {
                const remaining = parseInt(uncompressedHeader, 10);
                if (!Number.isNaN(remaining)) {
                  totalSize = offset + remaining;
                }
              }

              const isGzip = res.headers["content-encoding"] === "gzip";
              writeStream = fs.createWriteStream(partPath, { flags: offset === 0 ? "w" : "a" });
              const dataStream: NodeJS.ReadableStream = isGzip
                ? ((gunzip = zlib.createGunzip()), res.pipe(gunzip))
                : res;

              dataStream.on("data", (chunk: Buffer) => {
                bytesWritten += chunk.length;
                onProgress(bytesWritten, totalSize);
              });

              res.on("aborted", () => {
                writeStream?.destroy();
                finish(new Error("Not connected"));
              });
              res.on("error", (err) => {
                writeStream?.destroy();
                finish(err);
              });
              gunzip?.on("error", (err) => {
                writeStream?.destroy();
                finish(err);
              });
              writeStream.on("error", (err) => {
                req.destroy();
                finish(err);
              });
              writeStream.on("finish", () => {
                finish("done");
              });

              dataStream.pipe(writeStream);
            }
          );

          const onAbort = () => {
            req.destroy();
            gunzip?.destroy();
            writeStream?.destroy();
            finish(new Error("Aborted"));
          };
          signal.addEventListener("abort", onAbort, { once: true });

          req.on("error", (err) => {
            writeStream?.destroy();
            finish(err);
          });
          req.end();
        });

        if (result === "done") {
          fs.renameSync(partPath, task.local);
          this.activePartFiles.delete(partPath);
          onProgress(bytesWritten, Math.max(totalSize, bytesWritten));
          return;
        }

        if (result === "restart") {
          bytesWritten = 0;
          expectedInode = null;
          onProgress(0, totalSize);
          continue;
        }

        if (signal.aborted) {
          throw new Error("Aborted");
        }

        // Transient error: sync bytesWritten with actual .part file on disk and retry after short backoff
        if (attempt < DOWNLOAD_HTTP_RESUME_RETRIES) {
          try {
            bytesWritten = fs.existsSync(partPath) ? fs.statSync(partPath).size : 0;
          } catch {
            bytesWritten = 0;
          }
          onProgress(bytesWritten, totalSize);
          await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 300 * (attempt + 1));
            signal.addEventListener(
              "abort",
              () => {
                clearTimeout(timer);
                resolve();
              },
              { once: true }
            );
          });
          continue;
        }

        throw result;
      }
    } catch (err) {
      this.removePartFile(partPath);
      throw err;
    }
  }

  /** Downloads files over SFTP (fallback path for roboRIO and older Systemcore images). */
  private saveSftp(files: string[], savePath: string, isSingleFile: boolean) {
    this.sftpClient?.sftp(async (error, sftp) => {
      if (error) {
        this.handleError(error.message);
        return;
      }

      this.callbacks.sendMessage("set-progress", 0);
      if (isSingleFile) {
        sftp.fastGet(
          this.remotePath + files[0],
          savePath,
          {
            step: (sizeTransferred, _, sizeTotal) => {
              const win = this.callbacks.getWindow();
              if (!win || win.isDestroyed()) return;
              this.callbacks.sendMessage("set-progress", { current: sizeTransferred, total: sizeTotal });
            }
          },
          (error) => {
            if (error) {
              this.handleError(error.message);
            } else {
              const win = this.callbacks.getWindow();
              if (!win || win.isDestroyed()) return;
              this.callbacks.sendMessage("set-progress", 1);

              dialog
                .showMessageBox(win, {
                  type: "question",
                  message: this.callbacks.t("main.logs.openQuery"),
                  detail: this.callbacks.t("main.logs.openDetail", { name: path.basename(savePath) }),
                  icon: this.callbacks.windowIcon,
                  buttons: [this.callbacks.t("main.buttons.open"), this.callbacks.t("main.buttons.skip")],
                  defaultId: 0
                })
                .then((result) => {
                  if (result.response === 0) {
                    this.callbacks.getWindow()?.destroy();
                    this.stop();
                    this.callbacks.openFile(savePath);
                  }
                });
            }
          }
        );
      } else {
        const downloadTasks: DownloadTask[] = [];
        for (const file of files) {
          if (path.extname(file) === "") {
            try {
              const subFiles = await new Promise<FileEntry[] | undefined>((resolve) => {
                sftp.readdir(this.remotePath + file, (err, subList) => {
                  if (err) resolve(undefined);
                  else resolve(subList);
                });
              });
              if (subFiles) {
                const localFolderPath = path.join(savePath, file);
                if (!fs.existsSync(localFolderPath)) {
                  fs.mkdirSync(localFolderPath, { recursive: true });
                }
                for (const subFile of subFiles) {
                  if (!(subFile.attrs as Stats).isDirectory() && !subFile.filename.startsWith(".")) {
                    downloadTasks.push({
                      remote: this.remotePath + file + "/" + subFile.filename,
                      local: path.join(localFolderPath, subFile.filename),
                      size: subFile.attrs.size
                    });
                  }
                }
              }
            } catch (e) {
              console.error(e);
            }
          } else {
            const remoteSize = file in this.sftpFileSizeCache ? this.sftpFileSizeCache[file] : 0;
            downloadTasks.push({
              remote: this.remotePath + file,
              local: path.join(savePath, file),
              size: remoteSize
            });
          }
        }

        const totalCount = downloadTasks.length;
        let completeCount = 0;
        let skipCount = 0;
        const allSizesTransferred: number[] = new Array(downloadTasks.length).fill(0);
        let allSizesTotal = 0;

        const tasksToDownload: { task: DownloadTask; index: number }[] = [];
        for (let i = 0; i < downloadTasks.length; i++) {
          const task = downloadTasks[i];
          let shouldSkip = false;
          try {
            if (fs.existsSync(task.local) && fs.statSync(task.local).size >= task.size) {
              shouldSkip = true;
            }
          } catch {}

          if (shouldSkip) {
            completeCount++;
            skipCount++;
          } else {
            allSizesTotal += task.size;
            tasksToDownload.push({ task, index: i });
          }
        }

        if (tasksToDownload.length === 0) {
          this.callbacks.sendMessage("show-alert", this.callbacks.t("download.alertNoNewLogs"));
          return;
        }

        tasksToDownload.forEach(({ task, index }) => {
          sftp.fastGet(
            task.remote,
            task.local,
            {
              step: (sizeTransferred) => {
                allSizesTransferred[index] = sizeTransferred;
                const win = this.callbacks.getWindow();
                if (!win || win.isDestroyed()) return;
                const sumSizeTransferred = allSizesTransferred.reduce((a, b) => a + b, 0);
                this.callbacks.sendMessage("set-progress", {
                  current: sumSizeTransferred,
                  total: allSizesTotal
                });
              }
            },
            (error) => {
              if (error) {
                this.handleError(error.message);
              } else {
                completeCount++;
                if (completeCount >= totalCount) {
                  const newCount = completeCount - skipCount;
                  const message =
                    skipCount > 0
                      ? this.callbacks.t("download.alertSavedSkipped", {
                          count: newCount,
                          skipped: skipCount,
                          path: savePath
                        })
                      : this.callbacks.t("download.alertSaved", { count: completeCount, path: savePath });
                  const win = this.callbacks.getWindow();
                  if (!win || win.isDestroyed()) return;
                  this.callbacks.sendMessage("set-progress", 1);
                  this.callbacks.sendMessage("show-alert", message);
                }
              }
            }
          );
        });
      }
    });
  }

  private removePartFile(partPath: string) {
    this.activePartFiles.delete(partPath);
    try {
      if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
    } catch {}
  }

  private cleanupPartFiles() {
    Array.from(this.activePartFiles).forEach((partPath) => this.removePartFile(partPath));
  }
}
