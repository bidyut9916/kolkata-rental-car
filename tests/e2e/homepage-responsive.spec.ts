import { expect, test } from "@playwright/test";

const viewportWidths = [360, 390, 768, 1024, 1280, 1536];

test("homepage layout fits required viewport widths", async ({ page }) => {
  await page.goto("/");

  const heroImage = page.getByRole("img", { name: /Kolkata collage/i });
  const bookingForm = page.locator("form").filter({ has: page.getByRole("button", { name: "Get a quote" }) });
  const carGrid = page.locator("#cars > ul");
  const mobileBookBar = page.getByTestId("mobile-book-bar");

  for (const width of viewportWidths) {
    await page.setViewportSize({ width, height: 900 });
    await expect(heroImage).toBeVisible();
    await expect(bookingForm).toBeVisible();
    await expect(carGrid).toBeVisible();
    if (width < 640) await expect(mobileBookBar).toBeVisible();
    else await expect(mobileBookBar).toBeHidden();

    const measurements = await page.evaluate(() => {
      const image = document.querySelector<HTMLImageElement>('img[alt^="Kolkata collage"]');
      const form = document.querySelector<HTMLFormElement>("form");
      const grid = document.querySelector<HTMLElement>("#cars > ul");
      if (!image || !form || !grid) throw new Error("Expected homepage hero, booking form, and car grid.");
      return {
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        image: image.getBoundingClientRect().toJSON(),
        form: form.getBoundingClientRect().toJSON(),
        columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
      };
    });

    expect(measurements.documentWidth, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(measurements.viewportWidth);
    expect(measurements.columns, `wrong car grid columns at ${width}px`).toBe(width < 640 ? 1 : width < 1024 ? 2 : 3);
    if (width < 1024) {
      expect(measurements.form.y).toBeGreaterThanOrEqual(measurements.image.y + measurements.image.height - 1);
    } else {
      expect(measurements.form.y + measurements.form.height).toBeLessThanOrEqual(measurements.image.y + measurements.image.height + 1);
      expect(measurements.form.x).toBeGreaterThan(measurements.image.x);
    }
  }
});

test("car details page fits required viewport widths", async ({ page }) => {
  await page.goto("/cars/seed-tata-nexon");
  await expect(page.getByRole("heading", { name: "Tata Nexon" })).toBeVisible();

  for (const width of viewportWidths) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
    }));
    expect(dimensions.documentWidth, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewportWidth);
  }
});
