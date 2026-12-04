"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { ChevronDown } from "lucide-react"

import { gsap, MOTION_OK, ScrollTrigger } from "@/lib/gsap"

/*
 * "Keep scrolling" cue on the product page.
 * The photos and the buy box fill the first screen on a phone, so visitors may not know more
 * pieces wait below. A small glass pill under red studio light floats above the bottom bar,
 * steps aside while the visitor scrolls, comes back when they stop, and leaves for good once
 * the next pieces (or the reviews, when there are none) are on screen. Tapping it goes there.
 */
export function ScrollCue({ targets }: { /** Ids to lead to, first one found wins. */ targets: string[] }) {
  const t = useTranslations("product")
  const rootRef = React.useRef<HTMLButtonElement>(null)
  const [target, setTarget] = React.useState<HTMLElement | null>(null)

  React.useEffect(() => {
    const found = targets.map((id) => document.getElementById(id)).find(Boolean)
    setTarget((found?.closest("section") as HTMLElement | null) ?? found ?? null) // eslint-disable-line react-hooks/set-state-in-effect -- the target only exists in the DOM
  }, [targets])

  React.useEffect(() => {
    const el = rootRef.current
    if (!el || !target) return
    let done = false
    let idle: number | undefined
    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia()
      mm.add({ motion: MOTION_OK }, (c) => {
        const motion = !!c.conditions?.motion
        const float = el.querySelector("[data-float]")
        const dot = el.querySelector("[data-dot]")
        const glow = el.querySelector("[data-glow]")
        // Floating, the dot running down its rail, the light breathing: one slow loop each.
        const loops = motion
          ? [
              gsap.to(float, { y: -6, duration: 1.6, ease: "sine.inOut", repeat: -1, yoyo: true }),
              gsap.fromTo(dot, { y: 0, autoAlpha: 1 }, { y: 12, autoAlpha: 0, duration: 1.4, ease: "power2.in", repeat: -1, repeatDelay: 0.35 }),
              gsap.to(glow, { scale: 1.18, opacity: 0.85, duration: 1.8, ease: "sine.inOut", repeat: -1, yoyo: true }),
            ]
          : []

        // Never over the buy buttons or the colour/size choices.
        const blocksSomething = () => {
          const cue = el.getBoundingClientRect()
          const top = cue.top - 12
          const bottom = cue.bottom + 12
          return [...document.querySelectorAll("[data-cue-avoid]")].some((n) => {
            const r = n.getBoundingClientRect()
            return r.bottom > top && r.top < bottom
          })
        }
        const show = () => {
          if (done || blocksSomething()) return
          gsap.to(el, { autoAlpha: 1, y: 0, duration: motion ? 0.7 : 0.2, ease: "power3.out", overwrite: true })
        }
        const hide = (forever = false) => {
          if (forever) done = true
          gsap.to(el, { autoAlpha: 0, y: motion ? 18 : 0, duration: 0.35, ease: "power2.in", overwrite: true })
        }
        gsap.set(el, { autoAlpha: 0, y: motion ? 24 : 0 })
        const first = gsap.delayedCall(1.4, show)

        // The pieces are on screen: the cue has done its job.
        const arrived = ScrollTrigger.create({ trigger: target, start: "top 88%", onEnter: () => hide(true), onLeaveBack: () => (done = false) })
        if (arrived.isActive || arrived.progress > 0) done = true
        // Moving: step aside. Still for a moment (and not there yet): come back.
        const watch = ScrollTrigger.create({
          start: 0,
          end: "max",
          onUpdate: () => {
            hide()
            window.clearTimeout(idle)
            idle = window.setTimeout(show, 1600)
          },
        })
        return () => {
          first.kill()
          arrived.kill()
          watch.kill()
          loops.forEach((l) => l.kill())
        }
      })
    }, el)
    return () => {
      window.clearTimeout(idle)
      ctx.revert()
    }
  }, [target])

  if (!targets.length) return null
  return (
    <button
      ref={rootRef}
      type="button"
      onClick={() => {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        target?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" })
      }}
      aria-label={t("scrollCueLabel")}
      className="group invisible fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto w-max opacity-0 focus-visible:outline-none lg:bottom-8"
    >
      <span data-float className="relative block will-change-transform">
        {/* Red studio light under the pill. */}
        <span
          data-glow
          aria-hidden
          className="pointer-events-none absolute -inset-x-6 -inset-y-4 -z-10 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(212,20,20,0.55),rgba(163,13,13,0.18)_45%,transparent_72%)] opacity-60 blur-md"
        />
        <span className="flex items-center gap-3 rounded-full border border-king-bright-red/45 bg-king-black/70 py-2.5 ps-3 pe-4 shadow-[0_10px_34px_-8px_rgba(212,20,20,0.65),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl group-focus-visible:ring-2 group-focus-visible:ring-king-bright-red">
          {/* Rail with a dot running down it. */}
          <span aria-hidden className="relative h-6 w-3.5 rounded-full border border-white/35">
            <span data-dot className="absolute top-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-king-bright-red shadow-[0_0_8px_2px_rgba(212,20,20,0.8)]" />
          </span>
          <span className="king-label text-[0.625rem] text-king-white">{t("scrollCue")}</span>
          <ChevronDown aria-hidden className="size-3.5 text-king-bright-red" />
        </span>
      </span>
    </button>
  )
}
