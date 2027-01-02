// Copyright (c) 2021-2027 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { XzReadableStream } from "xz-decompress";

const CHUNK_SIZE = 64 * 1024;

/**
 * Decompresses XZ data.
 */
self.onmessage = async (event: MessageEvent) => {
  const { id, payload } = event.data as { id: number; payload: Uint8Array };

  const totalSize = payload.byteLength;
  let readOffset = 0;
  let lastProgress = 0;
  const compressedStream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (readOffset >= totalSize) {
        controller.close();
        return;
      }
      const end = Math.min(readOffset + CHUNK_SIZE, totalSize);
      controller.enqueue(payload.subarray(readOffset, end));
      readOffset = end;
      if (totalSize > 0) {
        const progress = readOffset / totalSize;
        if (progress - lastProgress > 0.01 || progress >= 1) {
          lastProgress = progress;
          self.postMessage({ id: id, progress: progress });
        }
      }
    }
  });

  const chunks: Uint8Array[] = [];
  let totalLength = 0;
  try {
    const reader = new XzReadableStream(compressedStream).getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      totalLength += value.length;
    }
  } catch {}

  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  self.postMessage({ id: id, payload: result }, { transfer: [result.buffer] });
};
