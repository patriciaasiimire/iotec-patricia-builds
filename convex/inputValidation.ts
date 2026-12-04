import { z } from "zod";

export const buyerEmailSchema = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .max(254, "Email addresses must be 254 characters or fewer.")
  .email("Enter a valid email address.");

export const iotecTestNumberSchema = z
  .string()
  .trim()
  .regex(
    /^011177777[0-9]$/,
    "Use an Iotec ITX test number from 0111777770 to 0111777779.",
  );

export const blogPurchaseInputSchema = z.object({
  buyerEmail: buyerEmailSchema,
  payer: iotecTestNumberSchema,
});

export const blogInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "The title must be at least 3 characters.")
      .max(120, "The title must be 120 characters or fewer."),
    description: z
      .string()
      .trim()
      .min(10, "The description must be at least 10 characters.")
      .max(300, "The description must be 300 characters or fewer."),
    content: z
      .array(
        z
          .string()
          .trim()
          .min(1, "Write at least one paragraph.")
          .max(10_000, "Each paragraph must be 10,000 characters or fewer."),
      )
      .min(1, "Write at least one paragraph.")
      .max(500, "An article can have at most 500 paragraphs."),
    richContentHtml: z
      .string()
      .min(1, "Add article content before saving.")
      .max(100_000, "The formatted article is too long."),
    category: z
      .string()
      .trim()
      .min(2, "The category must be at least 2 characters.")
      .max(50, "The category must be 50 characters or fewer."),
    status: z.enum(["draft", "published"]),
    publishedAt: z.number().finite().optional(),
    priceAmount: z.number().finite(),
    currency: z.string().trim().min(1, "Choose a currency.").max(8),
    isFree: z.boolean(),
  })
  .superRefine((blog, context) => {
    if (blog.status === "published" && blog.publishedAt === undefined) {
      context.addIssue({
        code: "custom",
        path: ["status"],
        message: "Add a publication date before publishing.",
      });
    }

    const totalContentCharacters = blog.content.reduce(
      (total, paragraph) => total + paragraph.length,
      0,
    );
    if (totalContentCharacters > 100_000) {
      context.addIssue({
        code: "custom",
        path: ["content"],
        message: "The article text must be 100,000 characters or fewer.",
      });
    }

    if (blog.isFree) {
      if (blog.priceAmount !== 0) {
        context.addIssue({
          code: "custom",
          path: ["priceAmount"],
          message: "Free articles must have a price of zero.",
        });
      }
      return;
    }

    if (blog.currency !== "ITX") {
      context.addIssue({
        code: "custom",
        path: ["currency"],
        message: "Paid articles must use ITX for the current Iotec checkout.",
      });
    }

    if (!Number.isSafeInteger(blog.priceAmount)) {
      context.addIssue({
        code: "custom",
        path: ["priceAmount"],
        message: "The price must be a whole number.",
      });
    } else if (blog.priceAmount < 500 || blog.priceAmount > 1_000_000_000) {
      context.addIssue({
        code: "custom",
        path: ["priceAmount"],
        message: "The ITX price must be between 500 and 1,000,000,000.",
      });
    }
  });
