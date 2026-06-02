// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import * as _ from "lodash-es";

import { MessageEvent } from "@lichtblick/suite";

import { VideoCodec, canonicalVideoCodec, isVideoKeyframe } from "./decodeImage";

type VideoLike = {
  format: string;
  data: Uint8Array;
};

export function filterCompressedVideoQueue<T extends VideoLike>(
  msgs: MessageEvent<T>[],
): MessageEvent<T>[] {
  if (msgs.length <= 1) {
    return msgs;
  }

  const originalIndex = new Map<MessageEvent<T>, number>();
  msgs.forEach((msg, index) => originalIndex.set(msg, index));

  const msgsByTopic = _.groupBy(msgs, (msg) => msg.topic);
  const kept: MessageEvent<T>[] = Object.values(msgsByTopic).flatMap(filterTopic);

  kept.sort((a, b) => (originalIndex.get(a) ?? 0) - (originalIndex.get(b) ?? 0));
  return kept;
}

function filterTopic<T extends VideoLike>(topicMsgs: MessageEvent<T>[]): MessageEvent<T>[] {
  const latest = topicMsgs.at(-1);
  if (latest == undefined) {
    return [];
  }
  const codec = canonicalVideoCodec(latest.message.format);
  if (codec === VideoCodec.H265) {
    return keepFromLatestKeyframe(topicMsgs);
  }
  return [latest];
}

function keepFromLatestKeyframe<T extends VideoLike>(topicMsgs: MessageEvent<T>[]): MessageEvent<T>[] {
  let keyIndex = -1;
  for (let i = topicMsgs.length - 1; i >= 0; i--) {
    if (isVideoKeyframe(topicMsgs[i]!.message)) {
      keyIndex = i;
      break;
    }
  }
  return topicMsgs.slice(Math.max(keyIndex, 0));
}
