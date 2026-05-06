// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { WebpackArgv } from "@lichtblick/suite-base/WebpackArgv";

import { WebpackConfigParams } from "./WebpackConfigParams";
import { webpackDevServerConfig } from "./webpackDevServerConfig";

function createTestParams(overrides: Partial<WebpackConfigParams> = {}): WebpackConfigParams {
  return {
    packageJson: {
      productName: "Test Product",
      name: "test-product",
      version: "1.0.0",
      description: "Test Description",
      productDescription: "Test Product Description",
      license: "MPL-2.0",
      author: { name: "Test Author", email: "test@example.com" },
      homepage: "https://example.com",
    },
    mainContext: "/test/main",
    mainEntrypoint: "./index.ts",
    rendererContext: "/test/renderer",
    rendererEntrypoint: "./index.tsx",
    quicklookContext: "/test/quicklook",
    quicklookEntrypoint: "./index.ts",
    preloadContext: "/test/preload",
    preloadEntrypoint: "./index.ts",
    outputPath: "/test/output",
    prodSourceMap: "source-map",
    ...overrides,
  };
}

describe("webpackDevServerConfig", () => {
  it("should use the default desktop dev server port", () => {
    // Given
    const params = createTestParams();
    const argv: WebpackArgv = {
      mode: "development",
      env: { WEBPACK_SERVE: true },
    };

    // When
    const config = webpackDevServerConfig(params)({}, argv);

    // Then
    expect(config.devServer?.port).toBe(8082);
  });

  it("should use a custom desktop dev server port", () => {
    // Given
    const params = createTestParams();
    const argv: WebpackArgv = {
      mode: "development",
      env: { WEBPACK_SERVE: true },
      port: 8090,
    };

    // When
    const config = webpackDevServerConfig(params)({}, argv);

    // Then
    expect(config.devServer?.port).toBe(8090);
  });
});
