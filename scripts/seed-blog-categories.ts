import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

function loadEnv() {
  for (const name of [".env.local", ".env"]) {
    const envPath = path.resolve(process.cwd(), name);
    if (!fs.existsSync(envPath)) continue;
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^([^#=\s]+)=(.*)$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    }
  }
}

loadEnv();

const prisma = new PrismaClient();

const CATEGORY_TREE = [
  {
    name: "Crochet Blogs",
    slug: "crochet-blogs",
    description:
      "Step-by-step crochet tutorials, blanket guides, yarn amount charts, and cozy project inspiration.",
    sortOrder: 1,
    children: [
      {
        name: "Blankets & Throws",
        slug: "blankets-throws",
        description: "Easy crochet blanket patterns, throw sizes, and step-by-step guides.",
        sortOrder: 1,
      },
      {
        name: "Temperature Blankets",
        slug: "temperature-blankets",
        description: "Colour charts, yarn calculations, and daily row-tracking tips.",
        sortOrder: 2,
      },
      {
        name: "Baby Blankets",
        slug: "baby-blankets",
        description: "Soft, beginner-friendly baby blanket patterns, sizes, and yarn picks.",
        sortOrder: 3,
      },
      {
        name: "Granny Squares",
        slug: "granny-squares",
        description: "Classic and modern granny square tutorials, joining tips, and layouts.",
        sortOrder: 4,
      },
      {
        name: "Beginner Guides",
        slug: "beginner-crochet-guides",
        description: "Essential hooks, yarns, stitch basics, and pattern-reading help.",
        sortOrder: 5,
      },
    ],
  },
  {
    name: "Sewing Patterns",
    slug: "sewing-patterns",
    description:
      "Practical sewing guides, printable garment patterns, bags, and handmade home projects.",
    sortOrder: 2,
    children: [
      {
        name: "Dresses & Tops",
        slug: "sewing-dresses-tops",
        description: "Everyday garment sewing patterns, fitting tips, and fabric guides.",
        sortOrder: 1,
      },
      {
        name: "Bags & Pouches",
        slug: "sewing-bags-pouches",
        description: "Tote bags, bows, zipper pouches, and quick gift sewing projects.",
        sortOrder: 2,
      },
      {
        name: "Home Decor",
        slug: "sewing-home-decor",
        description: "Cushions, table runners, aprons, and cozy room accents to sew.",
        sortOrder: 3,
      },
      {
        name: "Beginner Sewing",
        slug: "beginner-sewing",
        description: "Machine basics, seam finishes, and easy first sewing tutorials.",
        sortOrder: 4,
      },
    ],
  },
  {
    name: "Amigurumi & Embroidery",
    slug: "amigurumi-embroidery",
    description:
      "Cute plushie tutorials, no-sew amigurumi tips, safety eye charts, and embroidery stitch guides.",
    sortOrder: 3,
    children: [
      {
        name: "Amigurumi Basics",
        slug: "amigurumi-basics",
        description: "Magic ring, invisible decrease, stuffing, and safety eyes guides.",
        sortOrder: 1,
      },
      {
        name: "Amigurumi Plushies",
        slug: "amigurumi-plushies",
        description: "No-sew animals, cute characters, keychains, and plush toy tutorials.",
        sortOrder: 2,
      },
      {
        name: "Embroidery Designs",
        slug: "embroidery-designs",
        description: "Floral motifs, initial monograms, and hoop embroidery inspiration.",
        sortOrder: 3,
      },
      {
        name: "Stitch Tutorials",
        slug: "stitch-tutorials",
        description: "Illustrated stitch walkthroughs for faces, borders, and detailing.",
        sortOrder: 4,
      },
    ],
  },
  {
    name: "Games",
    slug: "games",
    description:
      "Fun yarn challenges, crochet quizzes, stitch-along games, and printable craft activities.",
    sortOrder: 4,
    children: [
      {
        name: "Crochet Challenges",
        slug: "crochet-challenges",
        description: "Weekend makes, stash-buster bingo, and mystery stitch-alongs.",
        sortOrder: 1,
      },
      {
        name: "Craft Quizzes",
        slug: "craft-quizzes",
        description: "Test your yarn, hook size, and crochet stitch knowledge.",
        sortOrder: 2,
      },
      {
        name: "Printable Activities",
        slug: "printable-activities",
        description: "Project trackers, row counters, and fun printable maker games.",
        sortOrder: 3,
      },
    ],
  },
];

// Explicit mapping for existing YarnCraftCo articles
const POST_ASSIGNMENTS: Record<string, { categorySlug: string; subCategorySlug: string }> = {
  temperatureblanketcrochet: {
    categorySlug: "crochet-blogs",
    subCategorySlug: "temperature-blankets",
  },
  amigurumipatterns: {
    categorySlug: "amigurumi-embroidery",
    subCategorySlug: "amigurumi-basics",
  },
  crochetbabyblanketpatterns: {
    categorySlug: "crochet-blogs",
    subCategorySlug: "baby-blankets",
  },
  grannysquareblanket: {
    categorySlug: "crochet-blogs",
    subCategorySlug: "granny-squares",
  },
  easycrochetblanketpatterns: {
    categorySlug: "crochet-blogs",
    subCategorySlug: "blankets-throws",
  },
  howtocrochetablanket: {
    categorySlug: "crochet-blogs",
    subCategorySlug: "blankets-throws",
  },
  crochetblanketpattern: {
    categorySlug: "crochet-blogs",
    subCategorySlug: "blankets-throws",
  },
};

async function main() {
  const idBySlug = new Map<string, string>();

  for (const cat of CATEGORY_TREE) {
    const parent = await prisma.blogCategory.upsert({
      where: { slug: cat.slug },
      create: {
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        parentId: null,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
      update: {
        name: cat.name,
        description: cat.description,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
    });
    idBySlug.set(cat.slug, parent.id);
    console.log(`[category] ${parent.name} (${parent.slug})`);

    for (const child of cat.children) {
      const sub = await prisma.blogCategory.upsert({
        where: { slug: child.slug },
        create: {
          name: child.name,
          slug: child.slug,
          description: child.description,
          parentId: parent.id,
          sortOrder: child.sortOrder,
          isActive: true,
        },
        update: {
          name: child.name,
          description: child.description,
          parentId: parent.id,
          sortOrder: child.sortOrder,
          isActive: true,
        },
      });
      idBySlug.set(child.slug, sub.id);
      console.log(`  └─ [sub] ${sub.name} (${sub.slug})`);
    }
  }

  let assigned = 0;
  const posts = await prisma.blogPost.findMany({
    select: { id: true, slug: true, categoryId: true, subCategoryId: true },
  });

  for (const post of posts) {
    if (post.categoryId) continue; // Respect any manual admin assignment
    const match = POST_ASSIGNMENTS[post.slug];
    if (match) {
      const categoryId = idBySlug.get(match.categorySlug) ?? null;
      const subCategoryId = idBySlug.get(match.subCategorySlug) ?? null;
      await prisma.blogPost.update({
        where: { id: post.id },
        data: { categoryId, subCategoryId },
      });
      assigned++;
      console.log(`[assigned] ${post.slug} -> ${match.categorySlug} / ${match.subCategorySlug}`);
    }
  }

  console.log(`\nDone! Seeded ${CATEGORY_TREE.length} top categories and assigned ${assigned} existing blog post(s).`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
