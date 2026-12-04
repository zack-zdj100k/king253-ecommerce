"use client"

import { useTranslations } from "next-intl"

import * as React from "react"
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react"

import { cn } from "@/lib/utils"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { ProductImage, productSizes, type Crop } from "@/components/shop/product-image"
import { imagesForColour, useProductSelection } from "@/components/shop/variant-picker"

type GalleryImage = Crop & { color?: string | null }

/** Shows the selected colour's photos (then the shared ones); restarts at photo 1 on colour change. */
export function ProductGallery({ images, name }: { images: GalleryImage[]; name: string }) {
  const colour = useProductSelection()?.colour ?? null
  const shown = imagesForColour(images, colour)
  const frameRef = React.useRef<HTMLDivElement>(null)
  const lastColour = React.useRef(colour)

  // A colour picked in the buy box (below the photos on phones, beside them on desktop) brings the
  // photos of that colour into view, so the visitor sees the piece in the colour they chose.
  React.useEffect(() => {
    if (lastColour.current === colour) return
    lastColour.current = colour
    const el = frameRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const hiddenEnough = r.top < 0 || r.top > window.innerHeight * 0.35
    if (!hiddenEnough) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    // Wait for the new photos to be laid out: a smooth scroll started during that re-render is cancelled.
    const id = window.setTimeout(() => el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }), 60)
    return () => window.clearTimeout(id)
  }, [colour])

  return (
    <div ref={frameRef} className="scroll-mt-20 lg:scroll-mt-28">
      <Gallery key={colour ?? "all"} images={shown} name={colour ? `${name} — ${colour}` : name} colour={colour} />
    </div>
  )
}

/** Gallery: hover-zoom on desktop, swipe on mobile, fullscreen viewer. */
function Gallery({ images, name, colour }: { images: Crop[]; name: string; colour?: string | null }) {
  const t = useTranslations("product")
  const [active, setActive] = React.useState(0)
  const [zoom, setZoom] = React.useState<{ x: number; y: number } | null>(null)
  const [fullscreen, setFullscreen] = React.useState(false)
  const stripRef = React.useRef<HTMLDivElement>(null)

  if (!images.length) {
    return <div className="king-chamfer aspect-[4/5] bg-king-surface-light [--cut:22px]" aria-hidden />
  }
  // Never index past the end (the list can shrink when the colour changes or a hot reload keeps old state).
  const safeActive = Math.max(0, Math.min(active, images.length - 1))
  const go = (i: number) => {
    const next = (i + images.length) % images.length
    setActive(next)
    stripRef.current?.children[next]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" })
  }

  return (
    <div className="relative animate-in duration-300 fade-in-0 motion-reduce:animate-none">
      {colour && (
        <p
          aria-hidden
          className="king-label pointer-events-none absolute top-3 start-0 z-10 flex animate-in items-center gap-2 bg-king-black/70 py-2 pr-3 pl-2.5 text-[0.625rem] text-king-white backdrop-blur duration-500 fade-in-0 slide-in-from-left-3 motion-reduce:animate-none lg:start-[88px]"
        >
          <span className="size-1.5 rounded-full bg-king-bright-red shadow-[0_0_10px_2px_rgba(212,20,20,0.7)]" />
          {colour}
        </p>
      )}
      {/* Mobile: swipeable strip */}
      <div
        ref={stripRef}
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:hidden [&::-webkit-scrollbar]:hidden"
        onScroll={(e) => {
          const el = e.currentTarget
          const slide = el.firstElementChild as HTMLElement | null
          if (!slide) return
          // Slides are narrower than the screen (the next photo peeks in), so step = slide + gap.
          // In Arabic (RTL) scrollLeft is negative, so use its size; never below 0.
          const i = Math.max(0, Math.min(images.length - 1, Math.round(Math.abs(el.scrollLeft) / (slide.offsetWidth + 12))))
          if (i !== active) setActive(i)
        }}
        aria-label={t("photos", { name })}
      >
        {images.map((img, i) => (
          <button
            key={`${img.url}-${i}`}
            type="button"
            onClick={() => setFullscreen(true)}
            className={cn(
              "relative aspect-[4/5] shrink-0 snap-center overflow-hidden bg-king-card",
              images.length > 1 ? "w-[78%] sm:w-[46%] md:w-[40%]" : "mx-auto w-[86%] sm:w-[56%] md:w-[48%]"
            )}
            aria-label={t("openPhoto", { n: i + 1, total: images.length })}
          >
            <ProductImage image={img} alt={img.alt ?? name} sizes={productSizes(img, [80, 46, 50])} preload={i === 0} />
          </button>
        ))}
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex justify-center gap-1.5 lg:hidden" aria-hidden>
          {images.map((img, i) => (
            <span key={`${img.url}-dot-${i}`} className={cn("h-[2px] transition-all", i === safeActive ? "w-6 bg-king-bright-red" : "w-2 bg-white/25")} />
          ))}
        </div>
      )}

      {/* Desktop: main frame with hover zoom + thumbnails */}
      <div className="hidden gap-4 lg:grid lg:grid-cols-[72px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          {images.map((img, i) => (
            <button
              key={`${img.url}-thumb-${i}`}
              type="button"
              onClick={() => setActive(i)}
              aria-label={t("showPhoto", { n: i + 1 })}
              aria-current={i === safeActive}
              className={cn(
                "king-chamfer relative aspect-[4/5] overflow-hidden bg-king-card [--cut:8px] transition-opacity",
                i === safeActive ? "opacity-100 ring-1 ring-king-bright-red" : "opacity-50 hover:opacity-90"
              )}
            >
              <ProductImage image={img} alt="" sizes="120px" />
            </button>
          ))}
        </div>
        <div
          className="king-chamfer group relative aspect-[4/5] cursor-zoom-in overflow-hidden bg-king-card [--cut:22px]"
          onPointerMove={(e) => {
            if (e.pointerType !== "mouse") return
            const r = e.currentTarget.getBoundingClientRect()
            setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 })
          }}
          onPointerLeave={() => setZoom(null)}
          onClick={() => setFullscreen(true)}
        >
          <div
            className="absolute inset-0 transition-transform duration-300 ease-out"
            style={zoom ? { transform: "scale(1.9)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
          >
            <ProductImage image={images[safeActive]} alt={images[safeActive].alt ?? name} sizes={productSizes(images[safeActive], [100, 100, 60])} preload />
          </div>
          <span className="king-label pointer-events-none absolute right-4 bottom-4 flex items-center gap-2 bg-black/50 px-3 py-2 text-[0.625rem] text-king-white backdrop-blur">
            <Expand className="size-3" aria-hidden /> {t("zoomHint")}
          </span>
        </div>
      </div>

      <Dialog open={fullscreen} onOpenChange={setFullscreen}>
        <DialogContent
          showCloseButton={false}
          className="h-[100svh] w-screen max-w-none rounded-none border-0 bg-black/95 p-0 sm:max-w-none"
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") go(safeActive + 1)
            if (e.key === "ArrowLeft") go(safeActive - 1)
          }}
        >
          <DialogTitle className="sr-only">{name} — photo {safeActive + 1}</DialogTitle>
          <DialogDescription className="sr-only">{t("arrowsHint")}</DialogDescription>
          <div className="relative h-full w-full">
            <ProductImage image={{ ...images[safeActive], zoom: 1 }} alt={images[safeActive].alt ?? name} sizes="100vw" className="!object-contain" />
          </div>
          <DialogClose className="absolute top-4 right-4 grid size-11 place-items-center rounded-full bg-white/10 text-king-white hover:bg-white/20" aria-label={t("close")}>
            <X className="size-5" />
          </DialogClose>
          {images.length > 1 && (
            <>
              <button type="button" onClick={() => go(safeActive - 1)} aria-label={t("previous")} className="absolute top-1/2 left-4 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-king-white hover:bg-white/20">
                <ChevronLeft className="size-5" />
              </button>
              <button type="button" onClick={() => go(safeActive + 1)} aria-label={t("next")} className="absolute top-1/2 right-4 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-king-white hover:bg-white/20">
                <ChevronRight className="size-5" />
              </button>
              <p className="king-label absolute bottom-5 left-1/2 -translate-x-1/2 text-[0.625rem] text-king-muted">
                {safeActive + 1} / {images.length}
              </p>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
