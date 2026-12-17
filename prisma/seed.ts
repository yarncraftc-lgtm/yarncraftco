import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { mkdir, writeFile, access } from "node:fs/promises";
import { join } from "node:path";

const prisma = new PrismaClient();

async function ensureSampleLocalFile(fileKey: string, title: string) {
  const baseDir = process.env.LOCAL_STORAGE_DIR ?? join(process.cwd(), "storage", "products");
  const safeRel = fileKey.replace(/^\/+/, "");
  const fullPath = join(baseDir, safeRel);
  const dir = join(fullPath, "..");
  await mkdir(dir, { recursive: true });
  try {
    await access(fullPath);
  } catch {
    await writeFile(
      fullPath,
      `Sample digital asset for "${title}" (${fileKey}). Replace via Admin > Products upload.\n`,
      "utf8",
    );
  }
}

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;

  if (process.env.NODE_ENV === "production" && (!adminEmail || !adminPassword)) {
    throw new Error("SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in production.");
  }

  const email = adminEmail ?? "admin@demo.test";
  const password = adminPassword ?? "Admin123!";
  const hashedPassword = await bcrypt.hash(password, 12);

  await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      name: "Admin",
      hashedPassword,
      role: Role.ADMIN,
    },
  });

  const products = [
    {
      slug: "ultimate-notion-kit",
      title: "Ultimate Notion Productivity Kit",
      shortDescription: "Complete Notion workspace for daily tasks, goals, and habit tracking.",
      description:
        "## What you get\n- Daily productivity dashboard\n- Weekly goal planner template\n- Automated habit tracker system\n\nIdeal for creators, freelancers, and remote teams who want a clean personal operating system.",
      priceIDR: 99000,
      salePriceIDR: 79000,
      images: [
        "https://images.unsplash.com/photo-1523475472560-d2df97ec485c?auto=format&fit=crop&w=900&q=80",
      ],
      fileKey: "products/notion-kit.zip",
      fileName: "notion-kit.zip",
      fileMime: "application/zip",
      seoTitle: "Ultimate Notion Productivity Kit - Workspace Template",
      seoDescription:
        "Complete Notion productivity template for task management, weekly goals, and automated habit tracking. Instant download.",
      tags: ["template", "productivity"],
    },
    {
      slug: "ai-prompt-bundle",
      title: "AI Prompt Bundle 200+",
      shortDescription: "Curated prompt library for ChatGPT, Claude, and Midjourney workflows.",
      description:
        "### Included in this bundle\n- 150+ writing and productivity prompts\n- 50+ design and visual direction prompts\n- Free lifetime v1.1 updates\n\nDelivered as ready-to-use PDF and Notion formats.",
      priceIDR: 149000,
      images: [
        "https://images.unsplash.com/photo-1545239351-1141bd82e8a6?auto=format&fit=crop&w=900&q=80",
      ],
      fileKey: "products/ai-prompt-bundle.zip",
      fileName: "ai-prompt-bundle.zip",
      fileMime: "application/zip",
      seoTitle: "AI Prompt Bundle 200+ - ChatGPT & Midjourney Prompts",
      seoDescription:
        "Collection of 200+ curated AI prompts for writing, productivity, and visual design in PDF and Notion formats.",
      tags: ["AI", "ebook"],
    },
    {
      slug: "brand-identity-pack",
      title: "Brand Identity Pack",
      shortDescription: "Figma brand kit + 30-page PDF styleguide for modern startups.",
      description:
        "### Inside the pack\n- Brand presentation deck template\n- 40+ Figma UI and identity components\n- 30-page editable PDF styleguide\n\nIncludes commercial license for 1 brand.",
      priceIDR: 249000,
      images: [
        "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=900&q=80",
      ],
      fileKey: "products/brand-identity-pack.zip",
      fileName: "brand-identity-pack.zip",
      fileMime: "application/zip",
      seoTitle: "Brand Identity Pack - Figma Template & Styleguide",
      seoDescription:
        "Figma brand identity kit with 40+ components and a 30-page PDF styleguide built for startups and studios.",
      tags: ["design", "template"],
    },
  ];

  for (const product of products) {
    const savedProduct = await prisma.product.upsert({
      where: { slug: product.slug },
      update: {
        title: product.title,
        shortDescription: product.shortDescription,
        description: product.description,
        priceIDR: product.priceIDR,
        salePriceIDR: product.salePriceIDR ?? null,
        images: JSON.stringify(product.images),
        fileKey: product.fileKey,
        fileName: product.fileName,
        fileMime: product.fileMime,
        seoTitle: product.seoTitle,
        seoDescription: product.seoDescription,
        tags: JSON.stringify(product.tags),
        isActive: true,
        deletedAt: null,
      },
      create: {
        ...product,
        images: JSON.stringify(product.images),
        tags: JSON.stringify(product.tags),
        isActive: true,
      },
    });

    await prisma.review.deleteMany({
      where: {
        productId: savedProduct.id,
        authorName: { in: ["Raka Pratama", "Nadia Putri"] },
      },
    });

    const existingReviewCount = await prisma.review.count({
      where: { productId: savedProduct.id },
    });
    if (existingReviewCount === 0) {
      await prisma.review.createMany({
        data: [
          {
            productId: savedProduct.id,
            authorName: "Alex Morgan",
            rating: 5,
            comment:
              "Instant download worked right after checkout. Super clean structure and saved me hours of setup.",
            isVerified: true,
            isApproved: true,
          },
          {
            productId: savedProduct.id,
            authorName: "Hannah Lee",
            rating: 5,
            comment:
              "Very thoughtful layout and easy to customize for my workflow. Worth every penny!",
            isVerified: true,
            isApproved: true,
          },
        ],
      });
    }

    if ((process.env.STORAGE_PROVIDER ?? "local") === "local" && process.env.NODE_ENV !== "production") {
      await ensureSampleLocalFile(product.fileKey, product.title);
    }
  }

  await prisma.settings.upsert({
    where: { id: "default-settings" },
    update: {},
    create: {
      id: "default-settings",
      storeName: process.env.STORE_NAME ?? "Digital Goods Store",
      contactEmail: process.env.STORE_CONTACT_EMAIL ?? "support@example.com",
      payment: JSON.stringify({
        activeGateway: "manual-qris",
        testMode: true,
        manual: {
          instructions:
            "Please complete your QRIS payment and send your payment proof to our support email.",
        },
        duitku: {
          baseUrl: process.env.DUITKU_BASE_URL ?? "https://api-sandbox.duitku.com",
          expiryPeriod: 60,
        },
        autoQris: {
          callbackUrl: process.env.AUTOQRIS_CALLBACK_URL ?? "",
        },
      }),
      storage: JSON.stringify({
        provider: process.env.STORAGE_PROVIDER ?? "local",
      }),
      policy: JSON.stringify({
        downloadExpiryHours: Number(process.env.DOWNLOAD_EXPIRY_HOURS ?? "72"),
        maxDownloads: Number(process.env.DOWNLOAD_MAX_COUNT ?? "3"),
      }),
    },
  });

  console.log("Seed data completed.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
