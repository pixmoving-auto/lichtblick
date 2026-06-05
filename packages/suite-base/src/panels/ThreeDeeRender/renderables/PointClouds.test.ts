// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { findNearestPointCloudSyncEntry, SyncPointCloudEntry } from "./PointClouds";
import { makePose } from "../transforms";

function makeEntry(messageTime: bigint): SyncPointCloudEntry {
  return {
    receiveTime: messageTime,
    messageTime,
    pointCloud: {
      timestamp: { sec: Number(messageTime / 1_000_000_000n), nsec: Number(messageTime % 1_000_000_000n) },
      frame_id: "base_link",
      pose: makePose(),
      point_stride: 0,
      fields: [],
      data: new Uint8Array(),
    },
    originalMessage: undefined,
  };
}

describe("findNearestPointCloudSyncEntry", () => {
  it("returns the closest entry within the allowed delta", () => {
    const history = [makeEntry(100n), makeEntry(150n), makeEntry(210n)];

    expect(findNearestPointCloudSyncEntry(history, 160n, 100n)?.messageTime).toBe(150n);
    expect(findNearestPointCloudSyncEntry(history, 205n, 100n)?.messageTime).toBe(210n);
  });

  it("prefers the earlier message when two candidates are equally close", () => {
    const history = [makeEntry(100n), makeEntry(200n)];

    expect(findNearestPointCloudSyncEntry(history, 150n, 100n)?.messageTime).toBe(100n);
  });

  it("returns undefined when no entry is close enough", () => {
    const history = [makeEntry(100n), makeEntry(200n)];

    expect(findNearestPointCloudSyncEntry(history, 500n, 50n)).toBeUndefined();
  });
});
