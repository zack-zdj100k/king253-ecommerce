"use server"

import { eq } from "drizzle-orm"
import { redirect } from "next/navigation"
import { z } from "zod"

import { db } from "@/server/db"
import { categories, products, productVariants, testimonials } from "@/server/db/schema"
import { AppError } from "@/server/errors"
import { translateAllContent } from "@/server/content-translate"
import { translateCategory, translateProduct, translateTestimonial, translationReady, translationReason } from "@/server/translate"
import { adjustPhysicalStock, receiveStock } from "@/server/inventory"
import {
  addImages,
  createVariant,
  deleteCategory,
  deleteImage,
  deleteProduct,
  saveColour,
  setImageColour,
  deleteVariant,
  reorderImages,
  saveCategory,
  saveProduct,
  setMainImage,
  updateImage,
  updateVariant,
  type CategoryInput,
  saveProductStores,
  type ColourInput,
  type ProductInput,
  type VariantInput,
} from "@/server/products-admin"
import { adminAction } from "./_shared"

const id = z.uuid()
const productPaths = (pid?: string) => ["/admin/products", ...(pid ? [`/admin/products/${pid}`] : []), "/clothes", "/"]

export async function saveProductAction(productId: string | null, input: ProductInput) {
  const result = await adminAction(
    async ({ actor, warn }) => {
      const product = await saveProduct(db, productId ? id.parse(productId) : null, input, actor)
      // Arabic / French / English versions of the texts, automatically (never blocks the save).
      await translateProduct(db, product.id).catch((e) => warn(`Saved, but the automatic translation failed: ${translationReason(e)}`))
      return { id: product.id, slug: product.slug, status: product.status }
    },
    {
      revalidate: productPaths(productId ?? undefined),
      message: input.status === "published" ? "Saved — this product is in the shop (Clothes page)." : input.status === "draft" ? "Saved as DRAFT — it is hidden from the shop. Set Status to Published to show it." : "Saved as archived — hidden from the shop.",
    }
  )
  if (result.ok && !productId) redirect(`/admin/products/${result.data.id}`)
  return result
}

export async function createVariantAction(
  productId: string,
  input: VariantInput & { initialStock?: number; initialStoreId?: number | null; autoSku?: boolean }
) {
  return adminAction(
    async ({ actor }) => {
      await createVariant(db, id.parse(productId), { ...input, autoSku: input.autoSku === true }, actor)
    },
    { revalidate: productPaths(productId), message: "Variant added." }
  )
}

export async function updateVariantAction(productId: string, variantId: string, input: VariantInput) {
  return adminAction(
    async ({ actor }) => {
      await updateVariant(db, id.parse(variantId), input, actor)
    },
    { revalidate: productPaths(productId), message: "Variant saved." }
  )
}

export async function deleteVariantAction(productId: string, variantId: string) {
  return adminAction(
    async ({ actor }) => {
      await deleteVariant(db, id.parse(variantId), actor)
    },
    { revalidate: [...productPaths(productId), "/admin/inventory"], message: "Variant deleted." }
  )
}

/** Inventory page: delete a size/colour by its id only. */
export async function deleteInventoryVariantAction(variantId: string) {
  return adminAction(
    async ({ actor }) => {
      await deleteVariant(db, id.parse(variantId), actor)
    },
    { revalidate: ["/admin/inventory", "/admin/products", "/clothes", "/"], message: "Variant deleted." }
  )
}

export async function deleteProductAction(productId: string) {
  return adminAction(
    async ({ actor }) => {
      await deleteProduct(db, id.parse(productId), actor)
    },
    { revalidate: ["/admin/products", "/admin/inventory", "/admin", "/clothes", "/"], message: "Product deleted." }
  )
}

const shopId = z.number().int().positive()

/** Shops that sell this product. */
export async function saveProductStoresAction(productId: string, storeIds: number[]) {
  return adminAction(
    async ({ actor }) => {
      await saveProductStores(db, id.parse(productId), z.array(shopId).parse(storeIds), actor)
    },
    { revalidate: productPaths(productId), message: "Shops saved." }
  )
}

/** Physical stock change in one shop, with a mandatory reason (recorded in the stock ledger). */
export async function adjustStockAction(variantId: string, storeId: number, newPhysical: number, reason: string) {
  return adminAction(
    async ({ user }) => {
      const vid = id.parse(variantId)
      await db.transaction((tx) =>
        adjustPhysicalStock(tx, { variantId: vid, storeId: shopId.parse(storeId), newPhysical: z.number().int().parse(newPhysical), reason: String(reason), actorUserId: user.id })
      )
      const [v] = await db.select({ productId: productVariants.productId }).from(productVariants).where(eq(productVariants.id, vid))
      return v?.productId
    },
    { revalidate: ["/admin/inventory", "/admin/products", "/clothes"], message: "Stock updated." }
  )
}

const colourName = z.string().trim().min(1).max(60).nullable()

export async function addImagesAction(productId: string, urls: string[], color: string | null = null) {
  return adminAction(
    async ({ actor }) => {
      const clean = z.array(z.string().regex(/^\/(media|images)\/[\w/.-]+$/)).min(1).max(12).parse(urls)
      await addImages(db, id.parse(productId), clean, actor, colourName.parse(color))
    },
    { revalidate: productPaths(productId), message: "Images added." }
  )
}

export async function updateImageAction(productId: string, imageId: string, input: { alt: string; focusX: number; focusY: number; zoom: number }) {
  return adminAction(
    async () => {
      await updateImage(db, id.parse(imageId), input)
    },
    { revalidate: productPaths(productId), message: "Image saved." }
  )
}

export async function setMainImageAction(productId: string, imageId: string) {
  return adminAction(async () => setMainImage(db, id.parse(productId), id.parse(imageId)), { revalidate: productPaths(productId), message: "Main image set." })
}

export async function reorderImagesAction(productId: string, ids: string[]) {
  return adminAction(async () => reorderImages(db, id.parse(productId), z.array(z.uuid()).max(50).parse(ids)), { revalidate: productPaths(productId) })
}

export async function deleteImageAction(productId: string, imageId: string) {
  return adminAction(
    async ({ actor }) => {
      await deleteImage(db, id.parse(productId), id.parse(imageId), actor)
    },
    { revalidate: productPaths(productId), message: "Image removed." }
  )
}

const categoryPaths = ["/admin/products/categories", "/admin/products", "/clothes", "/"]

export async function saveCategoryAction(categoryId: number | null, input: CategoryInput) {
  return adminAction(
    async ({ warn }) => {
      const saved = await saveCategory(db, categoryId === null ? null : z.number().int().positive().parse(categoryId), input)
      // Arabic / French / English name and tagline, automatically (never blocks the save).
      if (saved) await translateCategory(db, saved.id).catch((e) => warn(`Saved, but the automatic translation failed: ${translationReason(e)}`))
    },
    { revalidate: categoryPaths, message: "Category saved." }
  )
}

export async function deleteCategoryAction(categoryId: number) {
  return adminAction(
    async ({ actor }) => {
      await deleteCategory(db, z.number().int().positive().parse(categoryId), actor)
    },
    { revalidate: categoryPaths, message: "Category deleted — its products were kept." }
  )
}

export async function saveColourAction(productId: string, from: string, input: ColourInput) {
  return adminAction(
    async ({ actor }) => {
      await saveColour(db, id.parse(productId), z.string().min(1).max(60).parse(from), input, actor)
    },
    { revalidate: [...productPaths(productId), "/admin/inventory"], message: "Colour saved." }
  )
}

export async function setImageColourAction(productId: string, imageId: string, color: string | null) {
  return adminAction(
    async () => {
      await setImageColour(db, id.parse(productId), id.parse(imageId), colourName.parse(color))
    },
    { revalidate: productPaths(productId), message: "Photo moved." }
  )
}

/** Add newly received units on top of the current stock. */
export async function receiveStockAction(variantId: string, storeId: number, quantity: number, note: string) {
  return adminAction(
    async ({ user }) => {
      const vid = id.parse(variantId)
      await db.transaction((tx) =>
        receiveStock(tx, { variantId: vid, storeId: shopId.parse(storeId), quantity: z.number().int().parse(quantity), note: String(note ?? ""), actorUserId: user.id })
      )
    },
    { revalidate: ["/admin/inventory", "/admin/products", "/clothes", "/"], message: "Stock added." }
  )
}

/**
 * Settings → "Translate everything now": products, categories, testimonials and the edited page texts.
 * Works through them one by one, keeps going when one fails, tells the admin the real reason, and
 * stops before the web server's time limit (click again to continue: finished items are skipped).
 */
export async function translateAllProductsAction() {
  return adminAction(
    async () => {
      if (!translationReady()) throw new AppError("NO_TRANSLATION_KEY", "Translation is not set up yet (DEEPL_API_KEY in the server .env).")
      const until = Date.now() + 45_000
      const failures: string[] = []
      let done = 0
      let skipped = 0
      let stopped = false
      const step = async (label: string, run: () => Promise<string>) => {
        if (stopped || Date.now() > until) {
          stopped = true
          return
        }
        try {
          const r = await run()
          if (r === "translated") done++
          else skipped++
        } catch (e) {
          failures.push(`${label}: ${translationReason(e)}`)
          // The same key/limit problem would repeat for every item: stop at the first one.
          if (e instanceof AppError && e.code === "TRANSLATION_FATAL") stopped = true
        }
      }
      for (const p of await db.select({ id: products.id, name: products.name }).from(products)) await step(`Product “${p.name}”`, () => translateProduct(db, p.id))
      for (const c of await db.select({ id: categories.id, name: categories.name }).from(categories)) await step(`Category “${c.name}”`, () => translateCategory(db, c.id))
      for (const t of await db.select({ id: testimonials.id, name: testimonials.name }).from(testimonials)) await step(`Testimonial of ${t.name}`, () => translateTestimonial(db, t.id))
      let pageTexts = 0
      if (!stopped) {
        const r = await translateAllContent(db, until)
        pageTexts = r.done
        failures.push(...r.failures)
        stopped = r.stopped
      }
      if (done + pageTexts === 0 && failures.length) throw new AppError("TRANSLATION_FAILED", `Nothing was translated. ${failures[0]}${failures.length > 1 ? ` (+${failures.length - 1} more)` : ""}`)
      const parts = [`${done} item(s) translated (products, categories, testimonials)`, `${pageTexts} page text(s) translated`]
      if (skipped) parts.push(`${skipped} already up to date`)
      if (failures.length) parts.push(`${failures.length} failed — ${failures.slice(0, 2).join("; ")}`)
      if (stopped) parts.push("stopped to stay within the time limit: click again to continue")
      return parts.join(". ") + "."
    },
    { revalidate: ["/clothes", "/", "/who-is-king", "/location"] }
  )
}
