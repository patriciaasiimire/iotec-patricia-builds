// // This public mutation will accept only a blog ID.
// // Convex will identify the signed-in user and read the blog’s price itself;
// // the browser won’t get to choose who is buying or how much the blog costs.

// import { getAuthUserId } from "@convex-dev/auth/server";
// import { ConvexError, v } from "convex/values";
// import { env, mutation } from "./_generated/server";

// export const createPendingBlogPurchase = mutation({
//     
// });