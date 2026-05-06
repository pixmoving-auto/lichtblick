// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

export const DEFAULT_DESKTOP_DEV_SERVER_PORT = 8082;

export function getDesktopDevServerPort(argvPort?: number | string): number {
  const port = argvPort ?? process.env.LICHTBLICK_DESKTOP_DEV_SERVER_PORT;

  if (port == undefined || port === "") {
    return DEFAULT_DESKTOP_DEV_SERVER_PORT;
  }

  const parsedPort = typeof port === "number" ? port : Number(port);

  if (!Number.isInteger(parsedPort) || parsedPort <= 0 || parsedPort > 65535) {
    throw new Error(`Invalid desktop dev server port: ${port}`);
  }

  return parsedPort;
}
