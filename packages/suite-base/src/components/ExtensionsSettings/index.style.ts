// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { makeStyles } from "tss-react/mui";

export const useStyles = makeStyles()((theme) => ({
  toolbar: {
    position: "sticky",
    top: 0,
    zIndex: 1,
    display: "flex",
    flexWrap: "wrap",
    gap: theme.spacing(1),
    alignItems: "center",
    backgroundColor: theme.palette.background.default,
    paddingBottom: 13,
  },
  searchBarPadding: {
    flex: "1 1 280px",
    minWidth: 0,
  },
  localExtensionInput: {
    display: "none",
  },
  localExtensionButton: {
    flex: "0 0 auto",
    whiteSpace: "nowrap",
  },
}));
