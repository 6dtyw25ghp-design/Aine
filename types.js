// Tipos compartidos solo para JSDoc/checkJs en desarrollo (v11 Fase
// 5.4): este módulo no tiene código en runtime más allá de un export
// vacío; las factories declaran `@param {import('./types.js').AppCtx}`.

/**
 * Ajustes del estado. Los campos opcionales pueden no venir en copias
 * antiguas; normalizeState (migrations.js) rellena los obligatorios.
 * @typedef {object} AineSettings
 * @property {number} workdayMinutes
 * @property {number} vacationDays
 * @property {string} vacationCountMode 'naturales' | 'laborables'
 * @property {string} municipality
 * @property {Record<string, string>|Array<object|string[]>} localHolidays fecha -> nombre (array solo en copias heredadas sin normalizar)
 * @property {string} theme 'dark' | 'light' | 'system'
 * @property {boolean} vibration
 * @property {boolean} boteIncome
 * @property {number|null} salaryCents
 * @property {{gasto: Record<string, number>, ingreso: Record<string, number>}} budgets sobres por categoría (céntimos)
 * @property {string} [region] región de festivos, si se eligió
 * @property {number} [dayCutoffHour] corte de día efectivo (0-12)
 * @property {string} [spendHorizon] horizonte de «puedes gastar»
 * @property {string|null} [nextPayDate]
 * @property {number} [weeklyContractMinutes]
 * @property {number} [freeDaysTarget] objetivo días libres (defecto 95)
 * @property {Array<{id:string,name:string,targetCents:number,savedCents:number,pct:number,since:string}>} [goals] metas de ahorro (v332)
 */

/**
 * Estado de Áine (dinero en céntimos enteros, fechas YYYY-MM-DD).
 * Las colecciones son filas ya normalizadas por migrations.js; aquí se
 * tipan como object porque cada fila admite campos opcionales según su
 * origen (ver normalizeState) y el modelo las trata de forma defensiva.
 * @typedef {object} AineState
 * @property {number} version
 * @property {number} schemaVersion
 * @property {Array<object>} accounts
 * @property {Array<object>} movements
 * @property {Array<object>} bote
 * @property {Array<object>} shifts
 * @property {Array<object>} recurring
 * @property {Array<object>} scheduled
 * @property {Array<object>} hora
 * @property {{gasto: string[], ingreso: string[]}} categories
 * @property {AineSettings} settings
 * @property {boolean} onboarded
 * @property {Record<string, number>} [settingsUpdatedAt] marcas por clave para sync
 * @property {Array<object>} [tombstones] borrados de filas propagados por sync
 * @property {Array<object>} [entryTombstones] borrados de entradas (v299)
 * @property {Record<string, number>} [entryUpdatedAt] marcas por entrada (v299)
 * @property {Record<string, Record<string, number>>} [rowFieldUpdatedAt] marcas por campo (v301)
 * @property {Array<object>} [categoryRenames] renombres de categoría (v301)
 * @property {number} [onboardedUpdatedAt] marca de onboarding (v301)
 * @property {object} [normalizeReport] informe transitorio de la última normalización (no se persiste como dato)
 */

/**
 * Contexto inyectado desde app.js. Cada factory recibe solo la lista
 * explícita de nombres que desestructura (pickCtx en app.js); este
 * typedef documenta el conjunto completo disponible en appCtx, así que
 * todo lo que no es núcleo va opcional: una factory no debe asumir que
 * recibe nombres que no pidió. Las firmas concretas se dan donde el
 * contrato es simple y estable; el resto sigue el patrón Function|object
 * de las hojas/vistas, cuyo detalle vive en cada factory.
 * @typedef {object} AppCtx
 * @property {() => AineState} getState estado siempre fresco, nunca capturado
 * @property {(next: AineState) => void} setState
 * @property {(opts?: {stamp?: boolean}) => boolean} save
 * @property {(opts?: {stamp?: boolean}) => Promise<boolean>} [saveDurable] guardar y esperar confirmación local durable
 * @property {(snapshot: AineState) => Promise<boolean>} [awaitDurableState] confirmación durable de un snapshot
 * @property {() => void} savePrefs
 * @property {() => void} render
 * @property {(msg: string, undo?: Function|null, opts?: object) => void} toast
 * @property {(action: object) => boolean} dispatch
 * @property {() => string} today fecha efectiva YYYY-MM-DD
 * @property {(n: number) => string} [dias] texto de días en singular/plural
 * @property {(label: string, inner: string) => string} [field] campo de hoja con label
 * @property {(label: string, id: string, attrs?: string) => string} [signField]
 * @property {(title: string, opts?: object) => string} [header] cabecera de pestaña
 * @property {(period: string) => string} [clampPeriod] periodo YYYY-MM acotado
 * @property {(period: string, dir: number) => string} [shiftPeriod]
 * @property {(cents: number, sign: string) => string} [fmtSignedEUR]
 * @property {(rec: object) => string} [freqLabel]
 * @property {() => string} [vacMode] 'naturales' | 'laborables'
 * @property {(year: number|string) => number} [vacUsedCount]
 * @property {() => number[]} [holidayYearsLoaded]
 * @property {() => Array<[string, string]>} [localHolidayEntries]
 * @property {(key: string) => string|null} [safeGet] localStorage sin lanzar
 * @property {() => boolean} [hasLegacyCopy]
 * @property {() => boolean} [deleteLegacyCopy]
 * @property {() => boolean} [gesturesOff]
 * @property {(off: boolean) => void} [setGesturesOff]
 * @property {() => string} [snapshot] estado serializado para deshacer
 * @property {(msg: string, before: string, opts?: object) => void} [pushUndo]
 * @property {() => string} [e2eState]
 * @property {() => string} [syncStatusText]
 * @property {() => object} [syncAlertState]
 * @property {() => object} [autoBackupInfo]
 * @property {object} [corrupt] datos dañados detectados al cargar (store.corrupt)
 * @property {object} [syncClient] cliente de sincronización (sync.js)
 * @property {object} [nav] navegación (tab, meses, filtros) con getters/setters
 * @property {Function|object} [accountOptions]
 * @property {Function|object} [allPaymentsForMonth]
 * @property {Function|object} [amountKeypadHTML]
 * @property {Function|object} [armGhostClickShield]
 * @property {Function|object} [categorySummaryRows]
 * @property {Function|object} [clearHistory]
 * @property {Function|object} [confirmDeletePayment]
 * @property {Function|object} [dayCell]
 * @property {Function|object} [dayType]
 * @property {Function|object} [deleteCategoryReassignEverywhere]
 * @property {Function|object} [deleteMovement]
 * @property {Function|object} [exportBackup]
 * @property {Function|object} [exportCSV]
 * @property {Function|object} [exportRawText]
 * @property {Function|object} [getCalMonth]
 * @property {Function|object} [getCalWeek]
 * @property {Function|object} [getFinCatKind]
 * @property {Function|object} [getFinFilter]
 * @property {Function|object} [getFinFiltersOpen]
 * @property {Function|object} [getFinMonth]
 * @property {Function|object} [getFinShow]
 * @property {Function|object} [getHoraShow]
 * @property {Function|object} [getLastExportAt]
 * @property {Function|object} [getTab]
 * @property {Function|object} [holidayName]
 * @property {Function|object} [importFromFile]
 * @property {Function|object} [importCsvFromFile]
 * @property {Function|object} [miniLine]
 * @property {Function|object} [monthNav]
 * @property {Function|object} [onboardingCard]
 * @property {Function|object} [openAddAccount]
 * @property {Function|object} [openAddMenu]
 * @property {Function|object} [openAdjustSheet]
 * @property {Function|object} [openBoteSheet]
 * @property {Function|object} [openCategoryMenu]
 * @property {Function|object} [openCloseDay]
 * @property {Function|object} [openContextMenu]
 * @property {Function|object} [openDayContext]
 * @property {Function|object} [openDaySheet]
 * @property {Function|object} [openDeleteCategory]
 * @property {Function|object} [openHoraAdjust]
 * @property {Function|object} [openMonthJump]
 * @property {Function|object} [openMovementContext]
 * @property {Function|object} [openMovementSheet]
 * @property {Function|object} [openPaySheet]
 * @property {Function|object} [openPaymentContext]
 * @property {Function|object} [openRecurringSheet]
 * @property {Function|object} [openScheduledSheet]
 * @property {Function|object} [openSearch]
 * @property {Function|object} [openSetup]
 * @property {Function|object} [openSheet]
 * @property {Function|object} [openShiftSheet]
 * @property {Function|object} [openTransferSheet]
 * @property {Function|object} [overdueOn]
 * @property {Function|object} [paymentRow]
 * @property {Function|object} [pendingItems]
 * @property {Function|object} [prefs]
 * @property {Function|object} [readHistory]
 * @property {Function|object} [renderAjustes]
 * @property {Function|object} [renderCalendario]
 * @property {Function|object} [renderFinanzas]
 * @property {Function|object} [renderHoy]
 * @property {Function|object} [restoreAutoBackup]
 * @property {Function|object} [setCatKind]
 * @property {Function|object} [setMonthSlide]
 * @property {Function|object} [setSkipTypedOnce]
 * @property {Function|object} [shareOrDownload]
 * @property {Function|object} [vibrate]
 * @property {Function|object} [bindAmountKeypad]
 * @property {Function|object} [bumpSyncGeneration]
 * @property {Function|object} [markImportedState]
 * @property {Function|object} [categoryOptions]
 * @property {Function|object} [chainSheet]
 * @property {Function|object} [clearErrorLog]
 * @property {Function|object} [closeSheet]
 * @property {Function|object} [closeSheetIfCurrent]
 * @property {Function|object} [exportErrorLog]
 * @property {Function|object} [getAutoBackups]
 * @property {Function|object} [getChartSel]
 * @property {Function|object} [getSubView]
 * @property {Function|object} [holidaysForYear]
 * @property {Function|object} [openAuthSheet]
 * @property {Function|object} [openDeleteAccountSheet]
 * @property {Function|object} [openDeleteCloudSheet]
 * @property {Function|object} [openE2ESheet]
 * @property {Function|object} [openSheetAfterClose]
 * @property {Function|object} [readErrorLog]
 * @property {Function|object} [readPerfLog]
 * @property {Function|object} [prepareDayCells]
 * @property {Function|object} [recurringStart]
 * @property {Function|object} [renameCategoryEverywhere]
 * @property {Function|object} [runSync]
 * @property {Function|object} [saveAutoBackup]
 * @property {Function|object} [setCalMonth]
 * @property {Function|object} [setFinMonth]
 * @property {Function|object} [setSyncStatus]
 * @property {Function|object} [setTab]
 * @property {Function|object} [swipeRow]
 * @property {Function|object} [weekBars]
 */

/** Ventana con las marcas de arranque que boot.js/app.js se pasan.
 * @typedef {Window & {__aineBooted?: boolean, __aineBootTimer?: number, __aineFramed?: boolean}} AineWindow */

export {};
