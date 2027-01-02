// Áine — modelo de datos y reglas de negocio (sin DOM, testeable en
// Node). Fachada (Fase 4c, v316): dinero en model-dinero.js, turnos en
// model-turnos.js y pagos en model-pagos.js. Los consumidores importan
// solo de aquí; la superficie es la misma de v315 (135 exports).
// Dinero siempre en céntimos enteros; textos y formatos es-ES.
export {
  SCHEMA_VERSION, PROFILE, LIMITS, MAX_CENTS, uid, todayStr, isDateStr, addDays, effectiveToday, daysInMonth, fmtEUR, fmtEURCell, parseEUR, numericValue, roundHalfAway, isTimeStr, normalizeText, emptyState, cashAccount, bankAccount, ACCOUNT_TYPES, accountDeleteBlocker, quickAmountsFor, DEFAULT_CATEGORIES, normalizeCategories, categoriesFor, normalizeBudgets, budgetsFor, ENTRY_TOMBSTONE_COLLECTIONS, MAX_ENTRY_TOMBSTONES, MAX_ENTRY_STAMPS, MAX_ROW_FIELD_STAMPS, MAX_CATEGORY_RENAMES, budgetStatus, signedCents, accountBalance, programmedMovements, accountProgrammedCents, totalBalance, spendableBalance, excludedFromSpendable, openingBalanceWarning, dayExpenseMovement, isBoteMovement, movementsCSV, boteCSV, boteInRange, monthSummary, boteAveragePerDay, monthEntraDetail, incomeBreakdown, incomeYearBreakdown, financialYearSummary, forecastBote, spendHorizon, forecast, goalShare, sameSpanComparison, yearStats, categorySummary, assertInvariants, exportBackup, migrateState, droppedTotal, normalizeStateWithReport, normalizeState, MERGE_COLLECTIONS, rowContentStats, pruneRowFieldStamps, mergeStates, createStampBaseline, updateStampBaseline, touchedSinceStamp, stampStateChanges, importLegacy, importBackup, buildState,
} from './model-dinero.js';
export {
  shiftMinutes, shiftImpact, weeklyContractSummary, calendarWeek, hoursBankMinutes, fmtHours, vacationRangePlan, vacUsedCount, workYearSummary,
} from './model-turnos.js';
export {
  normalizeEveryMonths, isPeriodStr, addPeriods, anchorPeriodOf, isRecurringPeriod, recurringStartPeriod, recurringAnchorWarning, isLastDayRecurring, recurringDueDate, isSkippedPeriod, recurringStatus, paymentsUntil, pendingPayments, overduePaymentsByDate, allPaymentsForMonth, paymentCalendar, filterMovements, prevPeriod, nextPeriod,
} from './model-pagos.js';
export * from './holidays.js';
import { atomicMutator, deleteAccountImpl, setBudgetImpl, adjustAccountImpl, upsertBoteImpl, deleteBoteImpl, moveBoteImpl, setBoteIncomeImpl, closeDayImpl, renameCategoryImpl, deleteCategoryReassignImpl } from './model-dinero.js';
import { repeatShiftWeeksImpl, confirmShiftImpl, copyWeekImpl, markVacationRangeImpl } from './model-turnos.js';
import { payRecurringImpl, skipRecurringImpl, unskipRecurringImpl, unpayRecurringImpl, payScheduledImpl, unpayScheduledImpl, deletePaymentImpl } from './model-pagos.js';
// Mutadores atómicos v171 (implementaciones en cada submódulo).
export const deleteAccount = atomicMutator(deleteAccountImpl);
export const setBudget = atomicMutator(setBudgetImpl);
export const adjustAccount = atomicMutator(adjustAccountImpl);
export const upsertBote = atomicMutator(upsertBoteImpl);
export const deleteBote = atomicMutator(deleteBoteImpl);
export const moveBote = atomicMutator(moveBoteImpl);
export const setBoteIncome = atomicMutator(setBoteIncomeImpl);
export const closeDay = atomicMutator(closeDayImpl);
export const repeatShiftWeeks = atomicMutator(repeatShiftWeeksImpl);
export const confirmShift = atomicMutator(confirmShiftImpl);
export const payRecurring = atomicMutator(payRecurringImpl);
export const skipRecurring = atomicMutator(skipRecurringImpl);
export const unskipRecurring = atomicMutator(unskipRecurringImpl);
export const unpayRecurring = atomicMutator(unpayRecurringImpl);
export const payScheduled = atomicMutator(payScheduledImpl);
export const unpayScheduled = atomicMutator(unpayScheduledImpl);
export const deletePayment = atomicMutator(deletePaymentImpl);
export const copyWeek = atomicMutator(copyWeekImpl);
export const markVacationRange = atomicMutator(markVacationRangeImpl);
export const renameCategory = atomicMutator(renameCategoryImpl);
export const deleteCategoryReassign = atomicMutator(deleteCategoryReassignImpl);
