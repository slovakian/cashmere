import { isSupportedCurrency } from './currencies.ts'
import type {
  CashmereSettings,
  DisplayMode,
  SiteOverrideValue,
  TightSpaceBehavior,
  TimeFormat,
  VisualStyle,
} from './types.ts'

export const SETTINGS_STORAGE_KEY = 'cashmere_settings_v1'

export const DEFAULT_SETTINGS: CashmereSettings = {
  effectiveWage: null,
  homeCurrency: 'USD',
  enabled: true,
  displayMode: 'inline',
  tightSpaceBehavior: 'hover',
  visualStyle: 'subtle',
  timeFormat: 'hours_minutes',
  useWorkdays: false,
  hoursPerWorkday: 8,
  showUnderOneMinute: false,
  minMinutesThreshold: 1,
  convertForeignCurrencies: true,
  siteOverrides: {},
  revision: 0,
}

const VALID_DISPLAY_MODES: ReadonlySet<DisplayMode> = new Set([
  'inline',
  'floating',
  'replace',
  'hover',
])
const VALID_TIGHT_SPACE_BEHAVIORS: ReadonlySet<TightSpaceBehavior> = new Set([
  'hover',
  'floating',
  'hide',
])
const VALID_VISUAL_STYLES: ReadonlySet<VisualStyle> = new Set(['subtle', 'pill'])
const VALID_TIME_FORMATS: ReadonlySet<TimeFormat> = new Set(['hours_minutes', 'decimal_hours'])

const FORBIDDEN_HOST_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
])

export function normalizeHostname(input: string): string {
  const trimmed = input.trim().toLowerCase()
  if (!trimmed) return ''
  let host = trimmed
  if (host.includes('://')) {
    try {
      host = new URL(host).hostname.toLowerCase()
    } catch {
      return ''
    }
  }
  const normalized = host.replace(/^www\./, '').replace(/\.+$/, '')
  if (!normalized || FORBIDDEN_HOST_KEYS.has(normalized)) return ''
  return normalized
}

export function normalizeSettings(raw: unknown): CashmereSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SETTINGS, siteOverrides: {} }
  }
  const obj = raw as Record<string, unknown>

  const wageRaw = obj.effectiveWage
  let effectiveWage: number | null = null
  if (typeof wageRaw === 'number' && Number.isFinite(wageRaw) && wageRaw > 0) {
    const rounded = Math.round(wageRaw * 100) / 100
    if (Number.isFinite(rounded) && rounded > 0) {
      effectiveWage = rounded
    }
  }

  const homeCurrency =
    typeof obj.homeCurrency === 'string' && isSupportedCurrency(obj.homeCurrency)
      ? obj.homeCurrency
      : DEFAULT_SETTINGS.homeCurrency

  const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_SETTINGS.enabled

  const displayMode =
    typeof obj.displayMode === 'string' && VALID_DISPLAY_MODES.has(obj.displayMode as DisplayMode)
      ? (obj.displayMode as DisplayMode)
      : DEFAULT_SETTINGS.displayMode

  const tightSpaceBehavior =
    typeof obj.tightSpaceBehavior === 'string' &&
    VALID_TIGHT_SPACE_BEHAVIORS.has(obj.tightSpaceBehavior as TightSpaceBehavior)
      ? (obj.tightSpaceBehavior as TightSpaceBehavior)
      : DEFAULT_SETTINGS.tightSpaceBehavior

  const visualStyle =
    typeof obj.visualStyle === 'string' && VALID_VISUAL_STYLES.has(obj.visualStyle as VisualStyle)
      ? (obj.visualStyle as VisualStyle)
      : DEFAULT_SETTINGS.visualStyle

  const timeFormat =
    typeof obj.timeFormat === 'string' && VALID_TIME_FORMATS.has(obj.timeFormat as TimeFormat)
      ? (obj.timeFormat as TimeFormat)
      : DEFAULT_SETTINGS.timeFormat

  const useWorkdays =
    typeof obj.useWorkdays === 'boolean' ? obj.useWorkdays : DEFAULT_SETTINGS.useWorkdays

  const hoursRaw = obj.hoursPerWorkday
  const hoursPerWorkday =
    typeof hoursRaw === 'number' && Number.isFinite(hoursRaw) && hoursRaw >= 1 && hoursRaw <= 24
      ? Math.round(hoursRaw * 10) / 10
      : DEFAULT_SETTINGS.hoursPerWorkday

  const showUnderOneMinute =
    typeof obj.showUnderOneMinute === 'boolean'
      ? obj.showUnderOneMinute
      : DEFAULT_SETTINGS.showUnderOneMinute

  const minRaw = obj.minMinutesThreshold
  let minMinutesThreshold = DEFAULT_SETTINGS.minMinutesThreshold
  if (typeof minRaw === 'number' && Number.isFinite(minRaw) && minRaw >= 0 && minRaw <= 10000) {
    const rounded = Math.round(minRaw * 10) / 10
    minMinutesThreshold = rounded === 0 ? 0 : rounded
  }

  const convertForeignCurrencies =
    typeof obj.convertForeignCurrencies === 'boolean'
      ? obj.convertForeignCurrencies
      : DEFAULT_SETTINGS.convertForeignCurrencies

  const siteOverrides: Record<string, 'force_on' | 'force_off'> = {}
  if (obj.siteOverrides && typeof obj.siteOverrides === 'object' && !Array.isArray(obj.siteOverrides)) {
    for (const [host, val] of Object.entries(obj.siteOverrides as Record<string, unknown>)) {
      const normalizedHost = normalizeHostname(host)
      if (!normalizedHost) continue
      if (val === 'force_on' || val === 'force_off') {
        siteOverrides[normalizedHost] = val
      }
    }
  }

  const revRaw = obj.revision
  const revision =
    typeof revRaw === 'number' && Number.isSafeInteger(revRaw) && revRaw >= 0
      ? revRaw === 0
        ? 0
        : revRaw
      : 0

  return {
    effectiveWage,
    homeCurrency,
    enabled,
    displayMode,
    tightSpaceBehavior,
    visualStyle,
    timeFormat,
    useWorkdays,
    hoursPerWorkday,
    showUnderOneMinute,
    minMinutesThreshold,
    convertForeignCurrencies,
    siteOverrides,
    revision,
  }
}

export function getSiteOverride(
  settings: CashmereSettings,
  hostname: string
): SiteOverrideValue {
  const host = normalizeHostname(hostname)
  if (!host) return 'auto'
  if (!Object.prototype.hasOwnProperty.call(settings.siteOverrides, host)) return 'auto'
  const val = settings.siteOverrides[host]
  return val === 'force_on' || val === 'force_off' ? val : 'auto'
}

export function withSiteOverride(
  settings: CashmereSettings,
  hostname: string,
  override: SiteOverrideValue
): CashmereSettings {
  const host = normalizeHostname(hostname)
  if (!host) return settings
  if (getSiteOverride(settings, host) === override) return settings
  const nextOverrides: Record<string, 'force_on' | 'force_off'> = { ...settings.siteOverrides }
  if (override === 'auto') {
    delete nextOverrides[host]
  } else {
    nextOverrides[host] = override
  }
  return {
    ...settings,
    siteOverrides: nextOverrides,
    revision: settings.revision + 1,
  }
}

/**
 * Pure decision function matching our TLA-verified activation state machine:
 * - Stay completely asleep until Effective Wage is entered.
 * - Global Off disables everywhere.
 * - Site Override beats automatic page detection.
 */
export function resolvePageActivation(
  settings: CashmereSettings,
  hostname: string,
  autoDetectedCommerce: boolean
): boolean {
  if (settings.effectiveWage === null || settings.effectiveWage <= 0) return false
  if (!settings.enabled) return false
  const override = getSiteOverride(settings, hostname)
  if (override === 'force_off') return false
  if (override === 'force_on') return true
  return autoDetectedCommerce
}
