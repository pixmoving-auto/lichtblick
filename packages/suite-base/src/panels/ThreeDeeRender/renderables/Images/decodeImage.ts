// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { RawImage } from "@foxglove/schemas";
import * as _ from "lodash-es";

import {
  decodeBGR8,
  decodeBGRA8,
  decodeBayerBGGR8,
  decodeBayerGBRG8,
  decodeBayerGRBG8,
  decodeBayerRGGB8,
  decodeFloat1c,
  decodeMono16,
  decodeMono8,
  decodeRGB8,
  decodeRGBA8,
  decodeUYVY,
  decodeYUYV,
} from "@lichtblick/den/image";
import { H264 as H264Parser, H265 as H265Parser, VideoPlayer } from "@lichtblick/den/video";
import { toNanoSec } from "@lichtblick/rostime";

import { CompressedImageTypes, CompressedVideo } from "./ImageTypes";
import { PreparedVideoFrame, PreparedVideoFrameStatus, PrepareVideoFrameContext } from "./types";
import { Image as RosImage } from "../../ros";
import { ColorModeSettings, getColorConverter } from "../colorMode";

export enum VideoCodec {
  H264 = "h264",
  H265 = "h265",
}

export function canonicalVideoCodec(format: string): VideoCodec | undefined {
  const normalizedFormat = format.toLowerCase();
  if (normalizedFormat.includes("h264")) {
    return VideoCodec.H264;
  }
  if (normalizedFormat.includes("h265") || normalizedFormat.includes("hevc")) {
    return VideoCodec.H265;
  }
  return undefined;
}

export function isKnownVideoFormat(format: string): boolean {
  return canonicalVideoCodec(format) != undefined;
}

export function isSupportedVideoFormat(format: string): boolean {
  return canonicalVideoCodec(format) != undefined;
}

export function getUnsupportedVideoFormatReason(format: string): string | undefined {
  if (!format.toLowerCase().includes("vp9") && !format.toLowerCase().includes("av1")) {
    return undefined;
  }
  return `Unsupported video format ${format}. This build currently supports h264 and h265/hevc only.`;
}

export async function decodeCompressedImageToBitmap(
  image: CompressedImageTypes,
  resizeWidth?: number,
): Promise<ImageBitmap> {
  const bitmapData = new Blob([new Uint8Array(image.data)], { type: `image/${image.format}` });
  return await createImageBitmap(bitmapData, { resizeWidth });
}

export function isVideoKeyframe(frameMsg: Pick<CompressedVideo, "data" | "format">): boolean {
  switch (canonicalVideoCodec(frameMsg.format)) {
    case VideoCodec.H264:
      return H264Parser.IsKeyframe(frameMsg.data);
    case VideoCodec.H265:
      return H265Parser.IsKeyframe(frameMsg.data);
  }
  return false;
}

export function getVideoDecoderConfig(
  frameMsg: Pick<CompressedVideo, "data" | "format">,
): VideoDecoderConfig | undefined {
  switch (canonicalVideoCodec(frameMsg.format)) {
    case VideoCodec.H264:
      return H264Parser.ParseDecoderConfig(frameMsg.data);
    case VideoCodec.H265:
      return H265Parser.ParseDecoderConfig(frameMsg.data);
  }
  return undefined;
}

export function prepareVideoFrame(
  frameMsg: Pick<CompressedVideo, "data" | "format">,
  context?: PrepareVideoFrameContext,
): PreparedVideoFrame {
  switch (canonicalVideoCodec(frameMsg.format)) {
    case VideoCodec.H265: {
      const frameInfo = H265Parser.InspectFrame(frameMsg.data, context?.h265);
      if (frameInfo.bitstreamFormat === "unknown" || frameInfo.normalizedData == undefined) {
        return {
          data: frameMsg.data,
          status: PreparedVideoFrameStatus.UnsupportedBitstream,
          diagnostics: "unsupported H.265 bitstream format",
          type: "delta",
        };
      }
      if (frameInfo.frameType === "B") {
        return {
          data: frameInfo.normalizedData,
          status: PreparedVideoFrameStatus.UnsupportedBFrame,
          diagnostics: "H.265 B frames are not supported",
          type: "delta",
        };
      }

      const type = frameInfo.isKeyframe ? "key" : "delta";
      return {
        data:
          type === "key"
            ? frameInfo.normalizedData
            : (H265Parser.StripParameterSets(frameInfo.normalizedData) ?? frameInfo.normalizedData),
        decoderConfig: H265Parser.ParseDecoderConfig(frameInfo.normalizedData),
        status: PreparedVideoFrameStatus.Ok,
        type,
      };
    }
    case VideoCodec.H264:
    default:
      return {
        data: frameMsg.data,
        decoderConfig: getVideoDecoderConfig(frameMsg),
        status: PreparedVideoFrameStatus.Ok,
        type: isVideoKeyframe(frameMsg) ? "key" : "delta",
      };
  }
}

export async function decodeCompressedVideoToBitmap(
  frameMsg: Pick<CompressedVideo, "timestamp"> | Pick<RosImage, "header">,
  preparedFrame: PreparedVideoFrame,
  videoPlayer: VideoPlayer,
  firstMessageTime: bigint,
  resizeWidth?: number,
): Promise<ImageBitmap> {
  if (!videoPlayer.isInitialized()) {
    return await emptyVideoFrame(videoPlayer, resizeWidth);
  }

  const timestamp = "header" in frameMsg ? frameMsg.header.stamp : frameMsg.timestamp;
  const timestampMicros = Number((toNanoSec(timestamp) - firstMessageTime) / 1000n);

  const videoFrame = await videoPlayer.decode(
    preparedFrame.data,
    timestampMicros,
    preparedFrame.type,
  );
  try {
    const frameToRender = videoFrame ?? videoPlayer.lastVideoFrame;
    if (!frameToRender) {
      return videoPlayer.lastImageBitmap ?? (await emptyVideoFrame(videoPlayer, resizeWidth));
    }
    if (!videoFrame && videoPlayer.lastImageBitmap) {
      return videoPlayer.lastImageBitmap;
    }
    const imageBitmap = await globalThis.createImageBitmap(frameToRender, { resizeWidth });
    videoPlayer.lastImageBitmap?.close();
    videoPlayer.lastImageBitmap = imageBitmap;
    return imageBitmap;
  } finally {
    videoFrame?.close();
  }
}

export const IMAGE_DEFAULT_COLOR_MODE_SETTINGS: Required<
  Omit<ColorModeSettings, "colorField" | "minValue" | "maxValue">
> = {
  colorMode: "gradient",
  flatColor: "#ffffff",
  gradient: ["#000000", "#ffffff"],
  colorMap: "turbo",
  explicitAlpha: 0,
};
const MIN_MAX_16_BIT = { minValue: 0, maxValue: 65535 };

export type RawImageOptions = ColorModeSettings;

export function decodeRawImage(
  image: RosImage | RawImage,
  options: Partial<RawImageOptions>,
  output: Uint8ClampedArray,
): void {
  const { encoding, width, height, step } = image;
  const is_bigendian = "is_bigendian" in image ? image.is_bigendian : false;
  const rawData = image.data as Uint8Array;
  switch (encoding) {
    case "yuv422":
    case "uyvy":
      decodeUYVY(rawData, width, height, step, output);
      break;
    case "yuv422_yuy2":
    case "yuyv":
      decodeYUYV(rawData, width, height, step, output);
      break;
    case "rgb8":
      decodeRGB8(rawData, width, height, step, output);
      break;
    case "rgba8":
      decodeRGBA8(rawData, width, height, step, output);
      break;
    case "bgra8":
      decodeBGRA8(rawData, width, height, step, output);
      break;
    case "bgr8":
    case "8UC3":
      decodeBGR8(rawData, width, height, step, output);
      break;
    case "32FC1":
      decodeFloat1c(rawData, width, height, step, is_bigendian, output);
      break;
    case "bayer_rggb8":
      decodeBayerRGGB8(rawData, width, height, step, output);
      break;
    case "bayer_bggr8":
      decodeBayerBGGR8(rawData, width, height, step, output);
      break;
    case "bayer_gbrg8":
      decodeBayerGBRG8(rawData, width, height, step, output);
      break;
    case "bayer_grbg8":
      decodeBayerGRBG8(rawData, width, height, step, output);
      break;
    case "mono8":
    case "8UC1":
      decodeMono8(rawData, width, height, step, output);
      break;
    case "mono16":
    case "16UC1": {
      const settings = _.merge({}, IMAGE_DEFAULT_COLOR_MODE_SETTINGS, MIN_MAX_16_BIT, options);
      if (settings.colorMode === "rgba-fields" || settings.colorMode === "flat") {
        throw Error(`${settings.colorMode} color mode is not supported for mono16 images`);
      }
      const min = settings.minValue;
      const max = settings.maxValue;
      const tempColor = { r: 0, g: 0, b: 0, a: 0 };
      const converter = getColorConverter(
        settings as ColorModeSettings & {
          colorMode: typeof settings.colorMode;
        },
        min,
        max,
      );
      decodeMono16(rawData, width, height, step, is_bigendian, output, {
        minValue: options.minValue,
        maxValue: options.maxValue,
        colorConverter: (value: number) => {
          converter(tempColor, value);
          return tempColor;
        },
      });
      break;
    }
    default:
      throw new Error(`Unsupported encoding ${encoding}`);
  }
}

export function emptyVideoFrame(
  videoPlayer?: VideoPlayer,
  resizeWidth?: number,
): Promise<ImageBitmap> {
  const width = resizeWidth ?? 32;
  const size = videoPlayer?.codedSize() ?? { width, height: width };
  const data = new ImageData(size.width, size.height);
  return createImageBitmap(data, { resizeWidth });
}
