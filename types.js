// Tipos compartidos solo para JSDoc/checkJs en desarrollo (v11 Fase
// 5.4): este módulo no tiene código en runtime más allá de un export
// vacío; las factories declaran `@param {import('./types.js').AppCtx}`.

/**
 * Estado de Áine (dinero en céntimos enteros, fechas YYYY-MM-DD).
 * @typedef {object} AineState
 * @property {Array<object>} accounts
 * @property {Array<object>} movements
 * @property {Array<object>} bote
 * @property {Array<object>} shifts
 * @property {Array<object>} recurring
 * @property {Array<object>} scheduled
 * @property {Array<object>} hora
 * @property {object} settings
 * @property {boolean} onboarded
 */

/**
 * Contexto inyectado desde app.js. Cada factory recibe solo la lista
 * explícita de nombres que desestructura (pickCtx en app.js); este
 * typedef documenta el conjunto completo disponible.
 * @typedef {object} AppCtx
 * @property {() => AineState} getState estado siempre fresco, nunca capturado
 * @property {(next: AineState) => void} setState
 * @property {() => boolean} save
 * @property {() => void} savePrefs
 * @property {() => void} render
 * @property {(msg: string, undo?: Function|null, opts?: object) => void} toast
 * @property {(action: object) => boolean} dispatch
 * @property {() => string} today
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
 * @property {Function|object} [syncPill]
 * @property {Function|object} [vibrate]
 * @property {Function|object} [weekBars]
 */

export {};
