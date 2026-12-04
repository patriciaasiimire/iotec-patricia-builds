import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Authenticated, AuthLoading, Unauthenticated, useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { PasskeySignInForm } from '@/components/PasskeySignInForm';
import { useState } from 'react';
import type { Id } from '../../../convex/_generated/dataModel';
import { UsernamePasswordSignInForm } from '@/components/UsernamePasswordSignInForm';
import { SimpleEditor } from '@/components/tiptap-templates/simple/simple-editor';
import { useNavigate } from '@/navigation/RouterContext';
import { PATHS } from '@/navigation/paths';


const escapeHtml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const paragraphsToHtml = (paragraphs: string[]) =>
  paragraphs
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\r?\n/g, "<br>")}</p>`)
    .join("");

const READING_SPEED_WORDS_PER_MINUTE = 200;

const estimateReadTimeMinutes = (plainText: string) => {
  const wordCount = plainText.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(wordCount / READING_SPEED_WORDS_PER_MINUTE));
};

export function AdminBlogsPage() {
  const navigate = useNavigate();

  // useState declarations:

  // isFormOpen remembers whether the form is visible.
  // title remembers what’s typed in its input.
  // useState(false) starts closed; useState("") starts with an empty title.
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [contentText, setContentText] = useState("");
  const [richContentHtml, setRichContentHtml] = useState("<p></p>");
  const [editorVersion, setEditorVersion] = useState(0);
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<"draft" | "published">("draft");
  const [isFree, setIsFree] = useState(true);
  // The text between <...> is a TypeScript union type:
  // status may only be "draft" or "published". It starts as "draft".
  // The free/paid setting is a boolean, so it starts as true.

  const [priceText, setPriceText] = useState("0");
  const [currency, setCurrency] = useState("ITX");
  // We’re storing the number inputs as text for now.
  // Even an HTML input with type="number" gives React a text value when you read event.target.value.
  // When we submit the form, we’ll convert those strings into numbers and check they’re valid.

  const [imageFile, setImageFile] = useState<File | null>(null);
  // File | null means “either a selected browser file, or nothing selected.”
  // This is different from the Convex Storage ID—we’ll get that only after uploading.

  const [imageStorageId, setImageStorageId] = useState<Id<"_storage"> | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // imageFile is the file selected on your computer.
  // imageStorageId will be the ID Convex gives us after it receives that file.

  const [isManagingBlog, setIsManagingBlog] = useState(false);
  const [blogActionError, setBlogActionError] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdBlogId, setCreatedBlogId] = useState<Id<"blogs"> | null>(null);
  // These remember whether a save is happening, any error, and the ID returned after a successful save.

  const [titleSearch, setTitleSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "draft" | "published" | "archived">("all");
  const [accessFilter, setAccessFilter] = useState<"all" | "free" | "paid">("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  // Each value remembers what the admin selected. "all" means “don’t narrow by this filter.”
  const [editingBlogId, setEditingBlogId] = useState<Id<"blogs"> | null>(null);
  const readTimeMinutes = estimateReadTimeMinutes(contentText);

  // useMutation declarations:
  const archiveSavedBlog = useMutation(api.blogs.archiveBlog);
  const restoreSavedBlog = useMutation(api.blogs.restoreArchivedBlog);
  const deleteSavedBlog = useMutation(api.blogs.deleteBlog);
  // get the upload function from Convex
  const generateUploadUrl = useMutation(api.blogs.generateBlogImageUploadUrl);
  // useMutation gives your page a function it can call.
  // Calling this one asks Convex for a temporary upload URL;
  // the server mutation checks that you’re an admin.

  const saveBlog = useMutation(api.blogs.createBlog);
  // useMutation gives the component a function for asking Convex to create the blog.
  // Convex’s generated types will tell TypeScript which fields that function needs.
  const updateSavedBlog = useMutation(api.blogs.updateBlog);

  const transferAdmin = useMutation(api.users.transferAdmin);
  const [newAdminUsername, setNewAdminUsername] = useState("");
  const [isTransferring, setIsTransferring] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);


  const currentUser = useQuery(api.users.currentUser, {});
  // This asks Convex for the current visitor’s own admin status.
  // It doesn’t let the browser choose whose status to check.

  const adminBlogs = useQuery(
    // This means: “If the current user is an admin, ask Convex for the list; otherwise, don’t run that query.”
    // The server-side admin check still protects the data either way.
    // useQuery keeps the list connected to Convex, so after you create a blog,
    // it should appear without you manually refreshing or reloading a local array.
    // That’s the beginning of proving that Convex—not temporary page state
    // is the source of truth.
    api.blogs.listAdminBlogs,
    currentUser?.isAdmin === true ? {} : "skip",
  );

  const blogBeingEdited = adminBlogs?.find((blog) => blog._id === editingBlogId) ?? null;
  // The state is either null (“I’m creating”) or a blog ID (“I’m editing this exact blog”). blogBeingEdited finds the saved record for that ID, so the form can be filled from Convex rather than from a hardcoded example.

  // derive the category choices and filtered list:
  // This filters the blogs already loaded from Convex; it does not edit or delete anything. toLowerCase() makes title search case-insensitive. Set removes duplicate categories, so each category appears once in its dropdown
  const blogsForFiltering = adminBlogs ?? [];
  const adminCategories = Array.from(new Set(blogsForFiltering.map((blog) => blog.category)),).sort();
  const filteredAdminBlogs = blogsForFiltering.filter((blog) => {
    const matchesTitle = blog.title
      .toLowerCase()
      .includes(titleSearch.trim().toLowerCase());

    const matchesCategory =
      categoryFilter === "all" || blog.category === categoryFilter;
    const matchesStatus =
      statusFilter === "all" || blog.status === statusFilter;
    const matchesAccess =
      accessFilter === "all" ||
      (accessFilter === "free" ? blog.isFree : !blog.isFree);

    return matchesTitle && matchesCategory && matchesStatus && matchesAccess;
  });
  const pageCount = Math.max(1, Math.ceil(filteredAdminBlogs.length / pageSize));
  const safePage = Math.min(currentPage, pageCount);
  const visibleAdminBlogs = filteredAdminBlogs.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );
  const publishedCount = blogsForFiltering.filter((blog) => blog.status === "published").length;
  const draftCount = blogsForFiltering.filter((blog) => blog.status === "draft").length;
  const archivedCount = blogsForFiltering.filter((blog) => blog.status === "archived").length;

  const manageBlog = async (
//     Id<"blogs"> says this must be an actual Convex blog ID—not an arbitrary string.
// "archive" | "restore" | "delete" is a union type: only those three action values are allowed.
// try/catch/finally lets the UI show backend errors and always turn off its loading state.
// window.confirm is the extra browser safeguard before permanent deletion. The backend’s purchase check is still the real protection.
    id: Id<"blogs">,
    title: string,
    action: "archive" | "restore" | "delete",
  ) => {
    if (action === "delete" && !window.confirm(`Permanently delete "${title}"? This cannot be undone.`)) {
      return;
    }

    setBlogActionError(null);
    setIsManagingBlog(true);

    try {
      if (action === "archive") {
        await archiveSavedBlog({id});
      } else if (action === "restore") {
        await restoreSavedBlog({id});
      } else{
        await deleteSavedBlog({id});
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setBlogActionError(
        message.includes("The blog has purchase records.")
          ? "This blog has purchase history, so it can't be permanently deleted. Archive it instead."
          : message || "Could not update this blog.",
      );
    } finally {
      setIsManagingBlog(false);
    }
  };


  // upload handler
  const handleUploadImage = async () => {
    setUploadError(null);

    if (!imageFile) {
      setUploadError("Choose an image first.")
      return;
    }

    if (!imageFile.type.startsWith("image/")) {
      setUploadError("Choose an image file.");
      return;
    }

    setIsUploading(true);

    try {
      const uploadUrl = await generateUploadUrl({});
      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-type": imageFile.type },
        body: imageFile,
      });

      if (!response.ok) {
        throw new Error("Convex could not upload the image.");
      }

      const result: unknown = await response.json();

      if (
        typeof result !== "object" ||
        result === null ||
        !("storageId" in result) ||
        typeof result.storageId !== "string"
      ) {
        throw new Error("The upload response didn't contain a storage ID.")
      }

      setImageStorageId(result.storageId as Id<"_storage">);
    } catch (error) {
      console.error("Image upload failed:", error);
      setUploadError(
        error instanceof Error ? error.message : "Image upload failed.",
      );
    } finally {
      setIsUploading(false);
    }
    // The sequence is:
    // ask Convex for a temporary URL → send the file to that URL → receive a storageId → remember it in React state.
    // The browser’s file picker’s accept="image/*" is only a hint,
    // so the handler also checks the selected file’s type.
  };

  // save action: It checks the form values, turns them into the types your Convex mutation expects, and asks Convex to create the blog.
  const handleSaveBlog = async () => {
    setCreateError(null);
    setCreatedBlogId(null);

    if (!title.trim() || !description.trim() || !category.trim()) {
      setCreateError("Enter a title, description, and category.");
      return;
    }

    const coverImageIdToSave =
      imageStorageId ??
      (imageFile === null ? blogBeingEdited?.coverImageId ?? null : null);

    if (coverImageIdToSave === null) {
      setCreateError("Upload the selected cover image before saving.");
      return;
    }

    const priceAmount = isFree ? 0 : Number(priceText);
    if (
      !isFree &&
      (currency !== "ITX" ||
        !Number.isSafeInteger(priceAmount) ||
        priceAmount < 500 ||
        priceAmount > 1_000_000_000)
    ) {
      setCreateError(
        "A paid blog must use an ITX price between 500 and 1,000,000,000.",
      );
      return;
    }

    // content validation
    const content = contentText
      .split(/\n+/)
      .map((paragraph) => paragraph.trim())
      .filter((paragraph) => paragraph.length > 0);

    if (content.length === 0) {
      setCreateError("Write at least one paragraph.");
      return;
    }

    const publishedAt =
      status === "published"
        ? blogBeingEdited?.status === "published"
          ? blogBeingEdited.publishedAt ?? Date.now()
          : Date.now()
        : undefined;
    // An already-published blog keeps its original date. A draft being published gets today’s date. A blog being changed back to draft has no publication date.

    setIsSaving(true);

    try {
      const blogValues = {
        title: title.trim(),
        description: description.trim(),
        content,
        richContentHtml,
        category: category.trim(),
        status,
        ...(publishedAt === undefined ? {} : {publishedAt}),
        coverImageId: coverImageIdToSave,
        priceAmount,
        currency,
        isFree,
      };

      if (editingBlogId === null) {
        const newBlogId = await saveBlog(blogValues);
        setCreatedBlogId(newBlogId);
      } else {
        await updateSavedBlog({
          id: editingBlogId,
          ...blogValues,
        });
        setCreatedBlogId(editingBlogId);
      }

    } catch (error) {
      console.error("Creating blog failed:", error);
      setCreateError(
        error instanceof Error ? error.message : "Could not create the blog."
      );
    } finally {
      setIsSaving(false);
    }
    // The checks make sure the required information is present.
    // Number(...) converts the number fields from input text to numbers.
    // The split(...).map(...).filter(...) turns paragraphs separated by blank lines into the string array your schema expects.
    // Date.now() supplies a publication timestamp only when the status is "published".
    // saveBlog(...) sends the prepared information—including the uploaded image ID—to Convex.
    // try/catch shows an error if saving fails; finally always turns off the saving indicator.
    // This form-side checking helps the author, but it’s not the security boundary. The Convex mutation still needs its own validation because someone could call it without using this form

    
  };

  return (
    <>
      <AuthLoading>
        <div className="mx-auto my-auto w-full max-w-md rounded-2xl border border-[#e8e6e0] bg-white p-8 text-center shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            The Pearl Compass
          </p>
          <p className="mt-3 font-serif text-xl">Checking your sign-in…</p>
        </div>
      </AuthLoading>

      {/* Unauthenticated means Convex has confirmed there’s no signed-in session,
so that’s where the sign-in form belongs. When sign-in succeeds,
Convex changes the auth state and this form disappears. */}
      <Unauthenticated>
        <div className="mx-auto my-auto w-full max-w-5xl py-8">
          <div className="mb-8 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              The Pearl Compass · Editor access
            </p>
            <h1 className="mt-3 font-serif text-3xl tracking-tight text-foreground sm:text-4xl">
              Welcome back
            </h1>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              Sign in to manage stories, publishing, and reader access.
            </p>
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <UsernamePasswordSignInForm />
            <PasskeySignInForm />
          </div>
          <p className="mt-6 text-center text-xs text-muted-foreground">
            Authorized editors only. Your sign-in is protected by The Pearl Compass.
          </p>
        </div>
      </Unauthenticated>

      <Authenticated>
        {currentUser === undefined ? (
          <p>Checking admin access...</p>
        ) : currentUser?.isAdmin ? (
          <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-10 sm:px-6 lg:px-8">
            <header className="flex flex-col gap-5 border-b border-[#e8e6e0] pb-7 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  Editorial workspace
                </p>
                <h1 className="mt-2 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
                  Articles &amp; Essays
                </h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Create, publish, and manage your writing.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <details className="relative">
                  <summary className="cursor-pointer list-none rounded-lg border border-[#e8e6e0] px-3 py-2 text-sm font-medium hover:bg-stone-50">
                    Transfer admin
                  </summary>
                  <form
                    className="absolute right-0 z-30 mt-2 w-[min(90vw,24rem)] rounded-xl border border-[#e8e6e0] bg-white p-4 shadow-xl"
                onSubmit={async (event) => {
                  event.preventDefault();
                  setTransferError(null);
                  setIsTransferring(true);

                  try {
                    await transferAdmin({
                      newAdminUsername: newAdminUsername.trim(),
                    });
                  } catch (error) {
                    console.error("Admin transer failed:", error);
                    setTransferError(error instanceof Error ? error.message : "Could not transfer admin access.",);
                  } finally {
                    setIsTransferring(false);
                  }
                }}
              >
                <label htmlFor="new-admin-username" className="text-sm font-medium">
                  New admin account username
                </label>
                <input
                  id='new-admin-username'
                  value={newAdminUsername}
                  onChange={(event) => setNewAdminUsername(event.target.value)}
                  required
                  disabled={isTransferring}
                  className="mt-2 w-full rounded-lg border px-3 py-2 text-sm"
                />

                <Button
                  type='submit'
                  disabled={isTransferring || newAdminUsername.trim() === ""}
                  className="mt-3 w-full"
                >
                  {isTransferring ? "Transferring access..." : "Transfer admin access"}
                </Button>

                {transferError !== null && <p role='alert' className="mt-2 text-sm text-red-700">{transferError}</p>}
                  </form>
                </details>
                <Button
                onClick={() =>{
                  setEditingBlogId(null); // Resetting editingBlogId to null is the key: it switches the form back to create mode.
                  setEditorVersion((version) => version + 1);
                  setTitle("");
                  setDescription("");
                  setContentText("");
                  setRichContentHtml("<p></p>");
                  setCategory("");
                  setStatus("draft");
                  setIsFree(true);
                  setPriceText("0");
                  setCurrency("ITX");
                  setImageFile(null);
                  setImageStorageId(null);
                  setCreateError(null);
                  setCreatedBlogId(null);
                  setIsFormOpen(true);
                }}
                type="button"
                className="px-4 py-2 text-sm font-medium shadow-sm"
              >
                <Plus aria-hidden="true" className="size-4" />
                <span>Create New Blog</span>
              </Button>
              </div>
            </header>

            {isFormOpen && (
              <div className="mt-8 max-w-4xl rounded-2xl border border-[#e8e6e0] bg-white p-5 shadow-sm sm:p-8">
                <h2 className="font-serif text-2xl font-medium">
                  {editingBlogId === null ? "Create a blog" : "Edit blog"}
                </h2>
                <p className="mb-6 mt-1 text-sm text-muted-foreground">
                  Shape the article, choose its access, and add an image for the listing.
                </p>
                {/* Title input */}
                <label htmlFor="blog-title" className="mb-2 block text-sm font-medium">
                  Blog title
                </label>
                <input id='blog-title' value={title} onChange={(event) => setTitle(event.target.value)} className="w-full rounded-lg border border-[#e8e6e0] px-3 py-2" placeholder='Enter a title' />
                <p className="mt-2 text-sm text-muted-foreground">
                  Title entered: {title || "Nothing yet"}
                </p>

                {/* Description input */}
                <label htmlFor="blog-description" className="mb-2 mt-6 block text-sm font-medium">
                  Short Description
                </label>
                <textarea id="blog-description" value={description} onChange={(event) => setDescription(event.target.value)} className='w-full rounded-lg border border-[#e8e6e0] px-3 py-2' rows={3} placeholder='A short summary for the blog card' />

                {/* Category */}
                <label htmlFor="blog-category" className="mb-2 mt-6 block text-sm font-medium">
                  Category
                </label>
                <input id='blog-category' value={category} onChange={(event) => setCategory(event.target.value)} className="w-full rounded-lg border border-[#e8e6e0] px-3 py-2" placeholder='For example, Friendship' />

                {/* controls to the form */}
                <label htmlFor="blog-status" className="mb-2 mt-6 block text-sm font-medium">
                  Status
                </label>
                <select id="blog-status" value={status} onChange={(event) => {
                  const nextStatus = event.target.value;

                  if (nextStatus === "draft" || nextStatus === "published")
                    setStatus(nextStatus);
                }}
                  className="w-full rounded-lg border border-[#e8e6e0] px-3 py-2">
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                </select>

                <label className="mt-6 flex items-center gap-2 text-sm font-medium">
                  <input type="checkbox" checked={isFree} onChange={(event) => setIsFree(event.target.checked)} />
                  This blog is free
                </label>

                <div className="mt-6 rounded-lg border border-border bg-muted/40 p-3">
                  <p className="text-sm font-medium">Estimated reading time</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {readTimeMinutes} min read
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Automatically estimated from article text at about 200 words per minute.
                  </p>
                </div>

                {!isFree && (
                  // {!isFree && (...)} means “show the price and currency inputs only when the free checkbox is not checked.”
                  // The database still needs priceAmount for free blogs,
                  // so we’ll send 0 for those when we wire up saving.
                  <>
                    <label htmlFor="blog-price" className="mb-2 mt-6 block text-sm font-medium">
                      Price amount
                    </label>
                    <input id='blog-price' type='number' min='500' max='1000000000' step='1' value={priceText} onChange={(event) => setPriceText(event.target.value)} className="w-full rounded-lg border border-[#e8e6e0] px-3 py-2" />

                    <label htmlFor="blog-currency" className="mb-2 mt-6 block text-sm font-medium">
                      Currency
                    </label>
                    <select
                      id="blog-currency"
                      value={currency}
                      onChange={(event) => setCurrency(event.target.value)}
                      className="w-full rounded-lg border border-[#e8e6e0] px-3 py-2"
                    >
                      {currency !== "ITX" && (
                        <option value={currency} disabled>
                          {currency} (legacy; not supported for checkout)
                        </option>
                      )}
                      <option value="ITX">ITX (Iotec staging)</option>
                    </select>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Paid checkout currently uses ITX and accepts prices from 500 to 1,000,000,000.
                    </p>
                  </>
                )}

                {/* Image file picker */}

                {/* type="file" opens the system’s file picker.
              accept="image/*" asks it to show image files.
              The browser gives us a list of selected files; [0] means “take the first one,”
              and ?? null means “use null if nothing was selected.” */}
                <label htmlFor="blog-cover-image" className="mb-2 mt-6 block text-sm font-medium">
                  Cover image
                </label>
                {blogBeingEdited?.coverImageUrl && imageFile === null && (
                  <img src={blogBeingEdited.coverImageUrl} alt={`Current cover for ${blogBeingEdited.title}`} className="mt-3 h-32 rounded-md object-cover" />
                )}
                <input id='blog-cover-image' type="file" accept='image/*' className='cursor-pointer text-sm text-[#57534e] file:mr-4 file:cursor-pointer file:rounded-md file:border-0 file:bg-[#1c1917] file:px-4 file:py-2 file:font-medium file:text-white hover:file:bg-[#292524]'
                  onChange={(event) => {
                    const selectedFile = event.currentTarget.files?.[0] ?? null;
                    setImageFile(selectedFile);
                    setImageStorageId(null); // This matters if you choose a different image after uploading the first one: the old storage ID must not accidentally be attached to the new blog.
                  }}
                />
                {imageFile && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Selected image: {imageFile.name}
                  </p>
                )}

                {/* Upload button and feedback */}
                <button type='button' onClick={handleUploadImage} disabled={!imageFile || isUploading} className='mt-4 self-start'>
                  {isUploading ? "Uploading image..." : "Upload image"}
                </button>

                {uploadError !== null && <p role='alert'>{uploadError}</p>}

                {imageStorageId !== null && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Image uploaded. Convex storage ID: {imageStorageId}
                  </p>
                )}
                {/* 
              disabled prevents upload when there’s no file selected or while an upload is already running.
              The displayed ID confirms the result;
              later, that ID becomes coverImageId in the blog document.
               */}

                {/* Article content */}
                <label htmlFor="blog-content" className="mb-2 mt-6 block text-sm font-medium">
                  Article content
                </label>
                {/* The editor is a child component;
                onChange is how it sends its latest content back up to the admin form. */}
                <SimpleEditor
                key={editorVersion} // The key makes React create a fresh editor when you start a different blog.
                initialContent={richContentHtml}
                onChange={(html, plainText) => {
                  setRichContentHtml(html);
                  setContentText(plainText);
                }}
                />
                <Button
                  type='button'
                  onClick={handleSaveBlog}
                  disabled={isSaving || isUploading}
                  className='mt-6'
                >
                  {isSaving
                    ? "Saving blog..."
                    : editingBlogId === null
                      ? "Save new blog"
                    :"Save changes"}
                </Button>

                {createError !== null && (
                  <p className="mt-3 text-sm text-red-600">
                    {createError}
                  </p>
                )}

                {createdBlogId !== null && (
                  <p role='status' className="mt-3 text-sm text-green-700">
                    Blog saved successfully. Its ID is {createdBlogId}
                  </p>
                )}
              </div>
            )}

            {blogActionError && (
              <p role='alert' className="mb-4 text-sm text-red-700">
                {blogActionError}
              </p>
            )}

            <section className="mt-12 space-y-6">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight">Blog dashboard</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Review, organize, and update your articles.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  { label: "Published", count: publishedCount, Icon: FileText, color: "text-emerald-700" },
                  { label: "Drafts", count: draftCount, Icon: Pencil, color: "text-amber-700" },
                  { label: "Archived", count: archivedCount, Icon: Archive, color: "text-slate-600" },
                ].map(({ label, count, Icon, color }) => (
                  <div key={label} className="rounded-xl border border-[#e8e6e0] bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-muted-foreground">{label}</p>
                      <Icon aria-hidden="true" className={`size-5 ${color}`} />
                    </div>
                    <p className="mt-3 text-3xl font-semibold">{adminBlogs === undefined ? "—" : count}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#e8e6e0] bg-white p-5 shadow-sm">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <label className="text-sm font-medium">
                    Search title
                    <input
                      type="search"
                      value={titleSearch}
                      onChange={(event) => {
                        setTitleSearch(event.target.value);
                        setCurrentPage(1);
                      }}
                      className="mt-1 w-full rounded-lg border px-3 py-2 font-normal"
                      placeholder="Search articles"
                    />
                  </label>

                  <label className="text-sm font-medium">
                    Category
                    <select
                      value={categoryFilter}
                      onChange={(event) => {
                        setCategoryFilter(event.target.value);
                        setCurrentPage(1);
                      }}
                      className="mt-1 w-full rounded-lg border px-3 py-2 font-normal"
                    >
                      <option value="all">All categories</option>
                      {adminCategories.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </label>

                  <label className="text-sm font-medium">
                    Access
                    <select
                      value={accessFilter}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (value === "all" || value === "free" || value === "paid") {
                          setAccessFilter(value);
                          setCurrentPage(1);
                        }
                      }}
                      className="mt-1 w-full rounded-lg border px-3 py-2 font-normal"
                    >
                      <option value="all">All access types</option>
                      <option value="free">Free</option>
                      <option value="paid">Paid</option>
                    </select>
                  </label>

                  <label className="text-sm font-medium">
                    Status
                    <select
                      value={statusFilter}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (
                          value === "all" ||
                          value === "draft" ||
                          value === "published" ||
                          value === "archived"
                        ) {
                          setStatusFilter(value);
                          setCurrentPage(1);
                        }
                      }}
                      className="mt-1 w-full rounded-lg border px-3 py-2 font-normal"
                    >
                      <option value="all">All statuses</option>
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="archived">Archived</option>
                    </select>
                  </label>
                </div>

                <div className="mt-5 overflow-x-auto rounded-lg border">
                  {adminBlogs === undefined ? (
                    <p className="p-6 text-sm text-muted-foreground">Loading saved blogs...</p>
                  ) : adminBlogs.length === 0 ? (
                    <p className="p-6 text-sm text-muted-foreground">No blogs have been created yet.</p>
                  ) : filteredAdminBlogs.length === 0 ? (
                    <p className="p-6 text-sm text-muted-foreground">No blogs match these filters.</p>
                  ) : (
                    <table className="w-full min-w-[850px] text-left text-sm">
                      <thead className="bg-stone-50 text-xs uppercase tracking-wide text-muted-foreground">
                        <tr>
                          <th scope="col" className="px-4 py-3">Date</th>
                          <th scope="col" className="px-4 py-3">Blog</th>
                          <th scope="col" className="px-4 py-3">Category</th>
                          <th scope="col" className="px-4 py-3">Access</th>
                          <th scope="col" className="px-4 py-3">Status</th>
                          <th scope="col" className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {visibleAdminBlogs.map((blog) => (
                          <tr key={blog._id} className="align-middle">
                            <td className="whitespace-nowrap px-4 py-4 text-muted-foreground">
                              {new Date(blog.createdAt).toLocaleDateString()}
                            </td>
                            <td className="max-w-sm px-4 py-4">
                              <div className="flex items-center gap-3">
                                {blog.coverImageUrl && (
                                  <img
                                    src={blog.coverImageUrl}
                                    alt=""
                                    className="size-12 shrink-0 rounded-md object-cover"
                                  />
                                )}
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-foreground">{blog.title}</p>
                                  <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                                    {blog.description}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-4">{blog.category}</td>
                            <td className="px-4 py-4">
                              <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium">
                                {blog.isFree ? "Free" : `${blog.currency} ${blog.priceAmount.toLocaleString()}`}
                              </span>
                            </td>
                            <td className="px-4 py-4">
                              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                blog.status === "published"
                                  ? "bg-emerald-50 text-emerald-800"
                                  : blog.status === "draft"
                                    ? "bg-amber-50 text-amber-800"
                                    : "bg-slate-100 text-slate-700"
                              }`}>
                                {blog.status}
                              </span>
                            </td>
                            <td className="px-4 py-4">
                              <div className="flex justify-end gap-1">
                                {(blog.status === "published" || !blog.isFree) && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    className="size-8 p-0"
                                    aria-label={`View ${blog.title}`}
                                    title="View article"
                                    onClick={() => navigate(`${PATHS.BLOG_DETAILS}?id=${encodeURIComponent(blog._id)}`)}
                                  >
                                    <Eye aria-hidden="true" className="size-4" />
                                  </Button>
                                )}
                                {blog.status !== "archived" && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    className="size-8 p-0"
                                    aria-label={`Edit ${blog.title}`}
                                    title="Edit article"
                                    onClick={() => {
                                      if (blog.status === "archived") return;
                                      setEditingBlogId(blog._id);
                                      setEditorVersion((version) => version + 1);
                                      setRichContentHtml(blog.richContentHtml ?? paragraphsToHtml(blog.content));
                                      setTitle(blog.title);
                                      setDescription(blog.description);
                                      setContentText(blog.content.join("\n"));
                                      setCategory(blog.category);
                                      setStatus(blog.status);
                                      setIsFree(blog.isFree);
                                      setPriceText(String(blog.priceAmount));
                                      setCurrency(blog.currency);
                                      setImageFile(null);
                                      setImageStorageId(null);
                                      setCreateError(null);
                                      setCreatedBlogId(null);
                                      setIsFormOpen(true);
                                      window.scrollTo({ top: 0, behavior: "smooth" });
                                    }}
                                  >
                                    <Pencil aria-hidden="true" className="size-4" />
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  variant="ghost"
                                  className="size-8 p-0"
                                  disabled={isManagingBlog}
                                  aria-label={`${blog.status === "archived" ? "Restore" : "Archive"} ${blog.title}`}
                                  title={blog.status === "archived" ? "Restore article" : "Archive article"}
                                  onClick={() => void manageBlog(
                                    blog._id,
                                    blog.title,
                                    blog.status === "archived" ? "restore" : "archive",
                                  )}
                                >
                                  {blog.status === "archived"
                                    ? <RotateCcw aria-hidden="true" className="size-4" />
                                    : <Archive aria-hidden="true" className="size-4" />}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  className="size-8 p-0 text-red-700 hover:text-red-800"
                                  disabled={isManagingBlog}
                                  aria-label={`Delete ${blog.title}`}
                                  title="Delete article"
                                  onClick={() => void manageBlog(blog._id, blog.title, "delete")}
                                >
                                  <Trash2 aria-hidden="true" className="size-4" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {filteredAdminBlogs.length > 0 && (
                  <div className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-muted-foreground">
                      Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filteredAdminBlogs.length)} of {filteredAdminBlogs.length}
                    </p>
                    <div className="flex items-center gap-2">
                      <label htmlFor="blogs-page-size" className="text-sm text-muted-foreground">Rows</label>
                      <select
                        id="blogs-page-size"
                        value={pageSize}
                        onChange={(event) => {
                          setPageSize(Number(event.target.value));
                          setCurrentPage(1);
                        }}
                        className="rounded-md border px-2 py-1.5 text-sm"
                      >
                        <option value={5}>5</option>
                        <option value={10}>10</option>
                        <option value={20}>20</option>
                      </select>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Previous page"
                        disabled={safePage === 1}
                        onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                      >
                        <ChevronLeft aria-hidden="true" className="size-4" />
                      </Button>
                      <span className="min-w-16 text-center text-sm">Page {safePage} of {pageCount}</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Next page"
                        disabled={safePage === pageCount}
                        onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}
                      >
                        <ChevronRight aria-hidden="true" className="size-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        ) : (
          <p>You're signed in, but this account isn’t an admin.</p>
        )}
      </Authenticated>
    </>
    // Why these checks?
    // Convex first restores the sign-in session.
    // Then currentUser checks the user record.
    // Only isAdmin: true gets the admin page;
    // newly registered users start as non-admin.
  )
}
