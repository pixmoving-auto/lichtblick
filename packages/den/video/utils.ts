// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

export function findNextStartCode(data: Uint8Array, start: number): number {
  let i = start;
  while (i < data.length - 3) {
    const isStartCode3Bytes = data[i + 0] === 0 && data[i + 1] === 0 && data[i + 2] === 1;
    if (isStartCode3Bytes) {
      return i;
    }
    const isStartCode4Bytes =
      i + 3 < data.length &&
      data[i + 0] === 0 &&
      data[i + 1] === 0 &&
      data[i + 2] === 0 &&
      data[i + 3] === 1;
    if (isStartCode4Bytes) {
      return i;
    }
    i++;
  }
  return data.length;
}

export function findNextStartCodeEnd(data: Uint8Array, start: number): number {
  const startCodeStart = findNextStartCode(data, start);
  if (startCodeStart === data.length) {
    return data.length;
  }
  const is4Byte =
    startCodeStart + 3 < data.length &&
    data[startCodeStart] === 0 &&
    data[startCodeStart + 1] === 0 &&
    data[startCodeStart + 2] === 0 &&
    data[startCodeStart + 3] === 1;
  return startCodeStart + (is4Byte ? 4 : 3);
}
