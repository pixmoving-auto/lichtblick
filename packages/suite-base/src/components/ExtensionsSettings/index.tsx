// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { UploadFile } from "@mui/icons-material";
import { Alert, AlertTitle, Button } from "@mui/material";
import { useSnackbar } from "notistack";
import { ChangeEvent, useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { ExtensionDetails } from "@lichtblick/suite-base/components/ExtensionDetails";
import useExtensionSettings from "@lichtblick/suite-base/components/ExtensionsSettings/hooks/useExtensionSettings";
import { FocusedExtension } from "@lichtblick/suite-base/components/ExtensionsSettings/types";
import SearchBar from "@lichtblick/suite-base/components/SearchBar/SearchBar";
import Stack from "@lichtblick/suite-base/components/Stack";
import { AllowedFileExtensions } from "@lichtblick/suite-base/constants/allowedFileExtensions";
import { useAnalytics } from "@lichtblick/suite-base/context/AnalyticsContext";
import { useExtensionCatalog } from "@lichtblick/suite-base/context/ExtensionCatalogContext";
import { AppEvent } from "@lichtblick/suite-base/services/IAnalytics";

import ExtensionList from "./components/ExtensionList/ExtensionList";
import { useStyles } from "./index.style";

export default function ExtensionsSettings(): React.ReactElement {
  const { t } = useTranslation("extensionsSettings");
  const { classes } = useStyles();
  const { enqueueSnackbar } = useSnackbar();
  const analytics = useAnalytics();
  const installExtensions = useExtensionCatalog((state) => state.installExtensions);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [focusedExtension, setFocusedExtension] = useState<FocusedExtension | undefined>();
  const [isInstallingLocalExtension, setIsInstallingLocalExtension] = useState(false);

  const {
    setUndebouncedFilterText,
    marketplaceEntries,
    refreshMarketplaceEntries,
    undebouncedFilterText,
    namespacedData,
    groupedMarketplaceData,
    debouncedFilterText,
  } = useExtensionSettings();

  const onClear = () => {
    setUndebouncedFilterText("");
  };

  const selectFocusedExtension = useCallback(
    (newFocusedExtension: FocusedExtension) => {
      setFocusedExtension(newFocusedExtension);
    },
    [setFocusedExtension],
  );

  const handleLocalExtensionChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files ?? []).filter((file) =>
        file.name.toLowerCase().endsWith(AllowedFileExtensions.FOXE),
      );
      event.target.value = "";

      if (files.length === 0) {
        return;
      }

      setIsInstallingLocalExtension(true);
      try {
        const extensions = await Promise.all(
          files.map(async (file) => ({
            buffer: new Uint8Array(await file.arrayBuffer()),
            file,
          })),
        );

        const results = await installExtensions("local", extensions);
        const failedResult = results.find((result) => !result.success);
        if (failedResult != undefined) {
          const loaderError = failedResult.loaderResults?.find((result) => !result.success)?.error;
          const message =
            loaderError instanceof Error
              ? loaderError.message
              : failedResult.error instanceof Error
                ? failedResult.error.message
                : t("failedToInstallLocalExtension");
          throw new Error(message);
        }

        await Promise.all(
          results
            .filter((result) => result.info != undefined)
            .map(async (result) => {
              await analytics.logEvent(AppEvent.EXTENSION_INSTALL, { type: result.info!.id });
            }),
        );

        enqueueSnackbar(
          `Installed ${files.length} local extension${files.length === 1 ? "" : "s"}.`,
          { variant: "success" },
        );
      } catch (error) {
        enqueueSnackbar(
          error instanceof Error ? error.message : t("failedToInstallLocalExtension"),
          { variant: "error" },
        );
      } finally {
        setIsInstallingLocalExtension(false);
      }
    },
    [analytics, enqueueSnackbar, installExtensions, t],
  );

  if (focusedExtension != undefined) {
    return (
      <ExtensionDetails
        installed={focusedExtension.installed}
        extension={focusedExtension.entry}
        onClose={() => {
          setFocusedExtension(undefined);
        }}
      />
    );
  }

  return (
    <Stack gap={1}>
      {marketplaceEntries.error && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={async () => await refreshMarketplaceEntries()}>
              Retry
            </Button>
          }
        >
          <AlertTitle>{t("failedToRetrieveMarketplaceExtensions")}</AlertTitle>
          {t("checkInternetConnection")}
        </Alert>
      )}
      <div className={classes.toolbar}>
        <input
          ref={fileInputRef}
          className={classes.localExtensionInput}
          type="file"
          accept={AllowedFileExtensions.FOXE}
          multiple
          onChange={(event) => {
            void handleLocalExtensionChange(event);
          }}
          data-testid="local-extension-file-input"
        />
        <SearchBar
          data-testid="SearchBarComponent"
          className={classes.searchBarPadding}
          id="extension-filter"
          placeholder={t("searchExtensions")}
          variant="outlined"
          onChange={(event) => {
            setUndebouncedFilterText(event.target.value);
          }}
          value={undebouncedFilterText}
          showClearIcon={!!debouncedFilterText}
          onClear={onClear}
        />
        <Button
          className={classes.localExtensionButton}
          variant="outlined"
          startIcon={<UploadFile />}
          disabled={isInstallingLocalExtension}
          onClick={() => {
            fileInputRef.current?.click();
          }}
        >
          {isInstallingLocalExtension ? t("installingLocalExtension") : t("installLocalExtension")}
        </Button>
      </div>
      {namespacedData.map(({ namespace, entries }) => (
        <ExtensionList
          key={namespace}
          filterText={debouncedFilterText}
          entries={entries}
          namespace={namespace}
          selectExtension={selectFocusedExtension}
        />
      ))}
      {groupedMarketplaceData.map(({ namespace, entries }) => (
        <ExtensionList
          key={namespace}
          filterText={debouncedFilterText}
          entries={entries}
          namespace={namespace}
          selectExtension={selectFocusedExtension}
        />
      ))}
    </Stack>
  );
}
