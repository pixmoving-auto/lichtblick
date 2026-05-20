// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { enqueueSnackbar } from "notistack";
import path from "path";
import { useCallback, useMemo } from "react";

import {
  IDataSourceFactory,
  usePlayerSelection,
} from "@lichtblick/suite-base/context/PlayerSelectionContext";
import { FILE_ACCEPT_TYPE } from "@lichtblick/suite-base/context/Workspace/constants";
import { normalizeExtensions } from "@lichtblick/suite-base/context/Workspace/utils";
import showOpenFilePicker from "@lichtblick/suite-base/util/showOpenFilePicker";

async function selectFilesWithInput(accept: string): Promise<File[]> {
  return await new Promise<File[]>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = accept;
    input.style.display = "none";

    input.addEventListener(
      "change",
      () => {
        const files = Array.from(input.files ?? []);
        input.remove();
        resolve(files);
      },
      { once: true },
    );

    input.addEventListener(
      "cancel",
      () => {
        input.remove();
        resolve([]);
      },
      { once: true },
    );

    document.body.appendChild(input);
    input.click();
  });
}

export function useOpenFile(sources: readonly IDataSourceFactory[]): () => Promise<void> {
  const { selectSource } = usePlayerSelection();

  const throwErrorAndSnackbar = (message: string): void => {
    enqueueSnackbar(message, { variant: "error" });
    throw new Error(message);
  };

  const allExtensions = useMemo(() => {
    return sources.reduce<string[]>((all, source) => {
      if (!source.supportedFileTypes) {
        return all;
      }

      return [...all, ...source.supportedFileTypes];
    }, []);
  }, [sources]);

  const normalizeExtensionsArray = useMemo(
    () => normalizeExtensions(allExtensions),
    [allExtensions],
  );

  return useCallback(async () => {
    const pickerOptions = {
      multiple: true,
      types: [
        {
          description: normalizeExtensionsArray.join(", "),
          accept: {
            [FILE_ACCEPT_TYPE]: normalizeExtensionsArray,
          },
        },
      ],
    } satisfies OpenFilePickerOptions;

    const supportsFileSystemAccessApi = typeof window.showOpenFilePicker === "function";
    const filesHandle = supportsFileSystemAccessApi
      ? await showOpenFilePicker(pickerOptions)
      : [];
    const selectedFiles = supportsFileSystemAccessApi
      ? await Promise.all(filesHandle.map(async (handle) => await handle.getFile()))
      : await selectFilesWithInput(normalizeExtensionsArray.join(","));

    if (selectedFiles.length === 0) {
      return;
    }

    const processedFiles = selectedFiles.map((file) => ({
      file,
      extension: path.extname(file.name),
    }));

    const uniqueExtensions = new Set(processedFiles.map(({ extension }) => extension));
    if (uniqueExtensions.size > 1) {
      throwErrorAndSnackbar(
        `Multiple file extensions detected: ${[...uniqueExtensions].join(
          ", ",
        )}. All files must have the same extension.`,
      );
    }

    const [extension] = uniqueExtensions;

    const matchingSources = sources.filter(
      (source) =>
        (source.supportedFileTypes &&
          source.type === "file" &&
          source.supportedFileTypes.includes(extension!)) ??
        false,
    );

    if (matchingSources.length === 0) {
      throwErrorAndSnackbar(`Cannot find a source to handle files with extension ${extension}`);
    }

    if (matchingSources.length > 1) {
      throwErrorAndSnackbar(
        `The file extension "${extension}" is not supported. Please select files with the following extensions: ${allExtensions.join(", ")}.`,
      );
    }

    /**
     * Should be removed when implement the rest of extensions.
     */
    if (extension !== ".mcap" && processedFiles.length > 1) {
      throwErrorAndSnackbar(`The application only support multiple files for MCAP extension.`);
    }
    selectSource(matchingSources[0]!.id,
      supportsFileSystemAccessApi
        ? {
            type: "file",
            handles: filesHandle,
          }
        : {
            type: "file",
            files: selectedFiles,
          });
  }, [allExtensions, normalizeExtensionsArray, selectSource, sources]);
}
