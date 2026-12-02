'use client'

import { Suspense, useEffect } from 'react'
// Pre-bundle session recorder so hard POS navigations do not wait on CDN lazy-recorder.
// Keep default `posthog-js` + `posthog-js/react` imports for a single shared instance.
import 'posthog-js/dist/posthog-recorder'
import posthog from 'posthog-js'
import { PostHogProvider as PHProvider } from 'posthog-js/react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

import { INTERNAL_QUERY_PARAM, syncInternalBrowser } from '@/lib/internalTraffic'

const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY
const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST

/**
 * Persist staff-browser status and stamp every later event with `is_internal`.
 * Must run after init and before child useEffects capture (e.g. TrackPosScan).
 * `hint` is the App Router URL so a client navigation is seen even when this
 * provider itself does not remount.
 */
function applyInternalDeviceCapture(hint?: { pathname?: string; search?: string }): void {
  if (!syncInternalBrowser(hint)) return
  if (!posthogKey) return
  posthog.register({ is_internal: true })
}

/** Re-apply the staff flag on the first load and on later client navigations. */
function InternalTrafficCapture(): null {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()
  const search = searchParams.toString()
  applyInternalDeviceCapture({ pathname, search })

  useEffect(() => {
    if (searchParams.get(INTERNAL_QUERY_PARAM) !== '1') return
    const params = new URLSearchParams(searchParams.toString())
    params.delete(INTERNAL_QUERY_PARAM)
    const qs = params.toString()
    router.replace(pathname + (qs ? `?${qs}` : ''), { scroll: false })
  }, [pathname, router, searchParams])

  return null
}

/**
 * Init must run before child useEffects (e.g. TrackPosScan).
 * useEffect-based init races: children capture while __loaded=false,
 * posthog.capture no-ops, and sessionStorage dedupe burns the slot.
 */
let clientInitialized = false
function ensurePostHogClient(): void {
  if (typeof window === 'undefined') return
  if (!clientInitialized && posthogKey) {
    posthog.init(posthogKey, {
      api_host: posthogHost,
      ui_host: process.env.NEXT_PUBLIC_POSTHOG_UI_HOST || posthogHost,
      capture_pageview: false, // handled by PostHogPageView
      capture_pageleave: true,
    })
    clientInitialized = true
  }
  // Window URL, before child effects. Client navigations are handled again
  // by InternalTrafficCapture with the App Router pathname and search.
  applyInternalDeviceCapture()
}

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  ensurePostHogClient()

  const content = (
    <>
      <Suspense fallback={null}>
        <InternalTrafficCapture />
      </Suspense>
      {children}
    </>
  )

  if (!posthogKey) return content

  return <PHProvider client={posthog}>{content}</PHProvider>
}
