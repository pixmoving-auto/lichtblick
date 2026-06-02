// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { Bitstream } from "../h264/Bitstream";

const PROFILE_SPACE_NAMES = ["", "A", "B", "C"] as const;

type ProfileTierLevel = {
  general_profile_space: number;
  general_tier_flag: number;
  general_profile_idc: number;
  general_profile_compatibility_flags: number;
  general_constraint_indicator_flags: number[];
  general_level_idc: number;
};

export class SPS {
  public nal_unit_type: number;
  public general_profile_space: number;
  public general_tier_flag: number;
  public general_profile_idc: number;
  public general_profile_compatibility_flags: number;
  public general_constraint_indicator_flags: number[];
  public general_level_idc: number;
  public chroma_format_idc: number;
  public separate_colour_plane_flag: number | undefined;
  public pic_width_in_luma_samples: number;
  public pic_height_in_luma_samples: number;
  public picWidth: number;
  public picHeight: number;

  public constructor(data: Uint8Array) {
    const bitstream = new Bitstream(data);

    const forbidden_zero_bit = bitstream.u_1();
    if (forbidden_zero_bit !== 0) {
      throw new Error("NALU error: invalid NALU header");
    }

    this.nal_unit_type = bitstream.u(6);
    if (this.nal_unit_type !== 33) {
      throw new Error("SPS error: not SPS");
    }

    bitstream.u(6); // nuh_layer_id
    bitstream.u(3); // nuh_temporal_id_plus1
    bitstream.u(4); // sps_video_parameter_set_id
    const sps_max_sub_layers_minus1 = bitstream.u(3);
    bitstream.u_1(); // sps_temporal_id_nesting_flag

    const profileTierLevel = parseProfileTierLevel(bitstream, sps_max_sub_layers_minus1);
    this.general_profile_space = profileTierLevel.general_profile_space;
    this.general_tier_flag = profileTierLevel.general_tier_flag;
    this.general_profile_idc = profileTierLevel.general_profile_idc;
    this.general_profile_compatibility_flags =
      profileTierLevel.general_profile_compatibility_flags;
    this.general_constraint_indicator_flags =
      profileTierLevel.general_constraint_indicator_flags;
    this.general_level_idc = profileTierLevel.general_level_idc;

    bitstream.ue_v(); // sps_seq_parameter_set_id
    this.chroma_format_idc = bitstream.ue_v();
    if (this.chroma_format_idc === 3) {
      this.separate_colour_plane_flag = bitstream.u_1();
    }

    this.pic_width_in_luma_samples = bitstream.ue_v();
    this.pic_height_in_luma_samples = bitstream.ue_v();
    this.picWidth = this.pic_width_in_luma_samples;
    this.picHeight = this.pic_height_in_luma_samples;

    const conformance_window_flag = bitstream.u_1();
    if (conformance_window_flag !== 0) {
      const conf_win_left_offset = bitstream.ue_v();
      const conf_win_right_offset = bitstream.ue_v();
      const conf_win_top_offset = bitstream.ue_v();
      const conf_win_bottom_offset = bitstream.ue_v();

      const chromaArrayType =
        this.separate_colour_plane_flag === 1 ? 0 : this.chroma_format_idc;
      const subWidthC = chromaArrayType === 1 || chromaArrayType === 2 ? 2 : 1;
      const subHeightC = chromaArrayType === 1 ? 2 : 1;

      this.picWidth -= subWidthC * (conf_win_left_offset + conf_win_right_offset);
      this.picHeight -= subHeightC * (conf_win_top_offset + conf_win_bottom_offset);
    }
  }

  public MIME(): string {
    const profileSpace = PROFILE_SPACE_NAMES[this.general_profile_space] ?? "";
    const compatibility = this.general_profile_compatibility_flags
      .toString(16)
      .toUpperCase();
    const tier = this.general_tier_flag === 0 ? "L" : "H";
    const level = this.general_level_idc.toString(10);
    const constraintBytes = [...this.general_constraint_indicator_flags];

    while (constraintBytes.length > 0 && constraintBytes[constraintBytes.length - 1] === 0) {
      constraintBytes.pop();
    }

    const constraints =
      constraintBytes.length > 0
        ? `.${constraintBytes.map((byte) => byte.toString(16).toUpperCase().padStart(2, "0")).join(".")}`
        : "";

    return `hvc1.${profileSpace}${this.general_profile_idc}.${compatibility}.${tier}${level}${constraints}`;
  }
}

function parseProfileTierLevel(bitstream: Bitstream, maxSubLayersMinus1: number): ProfileTierLevel {
  const general_profile_space = bitstream.u(2);
  const general_tier_flag = bitstream.u_1();
  const general_profile_idc = bitstream.u(5);

  let general_profile_compatibility_flags = 0;
  for (let i = 0; i < 32; i++) {
    general_profile_compatibility_flags |= bitstream.u_1() << i;
  }

  const general_constraint_indicator_flags = Array.from({ length: 6 }, () => bitstream.u(8));
  const general_level_idc = bitstream.u(8);

  const subLayerProfilePresentFlag: number[] = [];
  const subLayerLevelPresentFlag: number[] = [];
  for (let i = 0; i < maxSubLayersMinus1; i++) {
    subLayerProfilePresentFlag.push(bitstream.u_1());
    subLayerLevelPresentFlag.push(bitstream.u_1());
  }

  if (maxSubLayersMinus1 > 0) {
    for (let i = maxSubLayersMinus1; i < 8; i++) {
      bitstream.u(2); // reserved_zero_2bits
    }
  }

  for (let i = 0; i < maxSubLayersMinus1; i++) {
    if (subLayerProfilePresentFlag[i] === 1) {
      bitstream.u(2); // sub_layer_profile_space
      bitstream.u_1(); // sub_layer_tier_flag
      bitstream.u(5); // sub_layer_profile_idc
      for (let j = 0; j < 32; j++) {
        bitstream.u_1(); // sub_layer_profile_compatibility_flag[j]
      }
      for (let j = 0; j < 6; j++) {
        bitstream.u(8); // sub_layer_constraint_indicator_flags[j]
      }
    }
    if (subLayerLevelPresentFlag[i] === 1) {
      bitstream.u(8); // sub_layer_level_idc
    }
  }

  return {
    general_profile_space,
    general_tier_flag,
    general_profile_idc,
    general_profile_compatibility_flags,
    general_constraint_indicator_flags,
    general_level_idc,
  };
}
