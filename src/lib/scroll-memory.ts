"use client"

/*
 * Back to the product you opened.
 * Opening a product card remembers the list page and the card; going Back to that page
 * puts the card in view again instead of the top of the list (or the #catalog anchor).
 */

const KEY = "king:back-to-card"
const MAX_AGE = 30 * 60 * 1000

type Memory = { url: string; slug: string; y: number; at: number }

let lastPopAt = 0
let listening = false

/** Called once by SmoothScroll: notes Back/Forward (browser button, swipe or our Back button). */
export function watchHistoryMoves() {
  if (listening || typeof window === "undefined") return
  listening = true
  window.addEventListener("popstate", () => {
    lastPopAt = Date.now()
  })
}

/** True right after a Back/Forward move. */
export const cameBack = () => Date.now() - lastPopAt < 1500

const here = () => window.location.pathname + window.location.search

export function rememberCard(slug: string) {
  try {
    const memory: Memory = { url: here(), slug, y: window.scrollY, at: Date.now() }
    sessionStorage.setItem(KEY, JSON.stringify(memory))
  } catch {}
}

function take(): Memory | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const m = JSON.parse(raw) as Memory
    if (m.url !== here() || Date.now() - m.at > MAX_AGE || typeof m.slug !== "string") return null
    sessionStorage.removeItem(KEY)
    return m
  } catch {
    return null
  }
}

/**
 * After Back: wait for the remembered card to be on the page (the list can arrive a moment
 * later), then put it in the middle of the screen. Returns a cancel function, or null when
 * there is nothing to restore.
 */
export function restoreCard(scrollTo: (y: number) => void): (() => void) | null {
  const m = take()
  if (!m) return null
  let frame = 0
  let tries = 0
  let cancelled = false
  const tick = () => {
    if (cancelled) return
    const card = document.querySelector<HTMLElement>(`[data-product-slug="${CSS.escape(m.slug)}"]`)
    if (card) {
      const r = card.getBoundingClientRect()
      const y = window.scrollY + r.top - Math.max(0, (window.innerHeight - r.height) / 2)
      scrollTo(Math.max(0, y))
      // Late layout (images, fonts, the sticky filter bar) can move the card: settle once more.
      if (tries < 6) {
        tries = 6
        frame = window.setTimeout(tick, 220) as unknown as number
      }
      return
    }
    if (++tries > 40) {
      scrollTo(m.y)
      return
    }
    frame = window.setTimeout(tick, 50) as unknown as number
  }
  frame = window.setTimeout(tick, 0) as unknown as number
  return () => {
    cancelled = true
    window.clearTimeout(frame)
  }
}
