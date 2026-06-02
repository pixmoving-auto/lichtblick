// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { H265ParserContext } from "@lichtblick/den/video";

export enum PreparedVideoFrameStatus {
  Ok = "ok",
  UnsupportedBitstream = "unsupported-bitstream",
  UnsupportedBFrame = "unsupported-b-frame",
}

export type PreparedVideoFrame = {
  data: Uint8Array;
  decoderConfig?: VideoDecoderConfig;
  diagnostics?: string;
  status: PreparedVideoFrameStatus;
  type: "key" | "delta";
};

export type PrepareVideoFrameContext = {
  h265?: H265ParserContext;
};
