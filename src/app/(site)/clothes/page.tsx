import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"

import { db } from "@/server/db"
import { getCardsBySlugs, getCatalogFacets, getFeaturedProducts, listProducts, SORTS, type CatalogFilters, type Sort } from "@/server/catalog"
import { categoryCrop, getContent, lines, pairs } from "@/server/content"
import { Catalog } from "@/components/shop/catalog"
import { FeaturedHero } from "@/components/shop/clothes/featured-hero"
import { CategoryTiles } from "@/components/shop/clothes/category-tiles"
import { AssembleLook } from "@/components/shop/clothes/assemble-look"
import { ClothesValues, JoinBand } from "@/components/shop/clothes/clothes-values"
import { ScrollCue } from "@/components/product/scroll-cue"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages")
  return { title: t("clothesTitle"), description: t("clothesDescription") }
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
/** Every value of a filter that can hold several (?size=M&size=L), capped. */
const many = (v: string | string[] | undefined, max: number) =>
  [...new Set((Array.isArray(v) ? v : v ? [v] : []).map((x) => x.trim().slice(0, 60)).filter(Boolean))].slice(0, max)
const GENDERS = ["men", "women", "unisex"] as const
type Gender = (typeof GENDERS)[number]
const int = (v: string | undefined) => {
  const n = v ? Number.parseInt(v, 10) : Number.NaN
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

export default async function ClothesPage({ searchParams }: PageProps<"/clothes">) {
  const p = await searchParams
  const sort = one(p.sort)
  const genders = many(p.gender, 3).filter((g): g is Gender => (GENDERS as readonly string[]).includes(g))
  const sizes = many(p.size, 30)
  const colours = many(p.color, 30)
  const filters: CatalogFilters = {
    q: one(p.q)?.trim().slice(0, 80) || undefined,
    category: one(p.category)?.slice(0, 60) || undefined,
    size: sizes.length ? sizes : undefined,
    color: colours.length ? colours : undefined,
    gender: genders.length ? genders : undefined,
    minPrice: int(one(p.min)),
    maxPrice: int(one(p.max)),
    inStock: one(p.stock) === "1" || undefined,
    sort: SORTS.includes(sort as Sort) ? (sort as Sort) : undefined,
    page: int(one(p.page)) || 1,
  }

  const [result, facets, featured, look, basics, hero, join, categories] = await Promise.all([
    listProducts(db, filters),
    getCatalogFacets(db),
    getFeaturedProducts(db, 7),
    getContent(db, "clothes.look"),
    getContent(db, "clothes.basics"),
    getContent(db, "clothes.hero"),
    getContent(db, "clothes.join"),
    getContent(db, "home.categories"),
  ])
  const lookProducts = await getCardsBySlugs(db, [...new Set(lines(look.products))])

  return (
    <>
      <FeaturedHero products={featured} content={hero} />
      <CategoryTiles categories={facets.categories} crops={Object.fromEntries(facets.categories.map((c) => [c.slug, categoryCrop(categories, c.slug, c.imageUrl)]))} />
      <Catalog
        products={result.products}
        total={result.total}
        page={result.page}
        pages={result.pages}
        facets={facets}
        filters={filters}
      />
      <AssembleLook products={lookProducts} content={look} />
      <ClothesValues content={{ ...basics, features: pairs(basics.features) }} />
      <JoinBand content={join} />
      {/* The hero and the categories fill the first screens: point the way down to the pieces. */}
      <ScrollCue targets={["new-collection-title"]} />
    </>
  )
}
