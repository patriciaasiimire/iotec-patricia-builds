import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Authenticated, AuthLoading, Unauthenticated, useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { PasskeySignInForm } from '@/components/PasskeySignInForm';
import { useState } from 'react';
import type { Id } from '../../../convex/_generated/dataModel';
import { UsernamePasswordSignInForm } from '@/components/UsernamePasswordSignInForm';
import { SimpleEditor } from '@/components/tiptap-templates/simple/simple-editor';


export function AdminBlogsPage() {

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

  const [readTimeText, setReadTimeText] = useState("1");
  const [priceText, setPriceText] = useState("0");
  const [currency, setCurrency] = useState("UGX");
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
  // Each value remembers what the admin selected. "all" means “don’t narrow by this filter.”
  const [editingBlogId, setEditingBlogId] = useState<Id<"blogs"> | null>(null);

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

    return matchesTitle && matchesCategory && matchesStatus;
  });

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

    const readTimeMinutes = Number(readTimeText);
    if (!Number.isInteger(readTimeMinutes) || readTimeMinutes < 1) {
      setCreateError("Reading time must be a whole number above zero.")
      return;
    }

    const priceAmount = isFree ? 0 : Number(priceText);
    if (!isFree && (!Number.isFinite(priceAmount) || priceAmount <= 0)) {
      setCreateError("A paid blog needs a price above zero.")
      return;
    }

    if (!currency.trim()) {
      setCreateError("Enter a currency.");
      return;
    }

    // content validation
    const content = contentText
      .split(/\n\s*\n/)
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
        category: category.trim(),
        status,
        ...(publishedAt === undefined ? {} : {publishedAt}),
        coverImageId: coverImageIdToSave,
        readTimeMinutes,
        priceAmount, currency: currency.trim(),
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
        <p>Checking sign-in...</p>
      </AuthLoading>

      {/* Unauthenticated means Convex has confirmed there’s no signed-in session,
so that’s where the sign-in form belongs. When sign-in succeeds,
Convex changes the auth state and this form disappears. */}
      <Unauthenticated>
        <UsernamePasswordSignInForm />
        <p>Or continue with your passkey:</p>
        <PasskeySignInForm />
      </Unauthenticated>

      <Authenticated>
        {currentUser === undefined ? (
          <p>Checking admin access...</p>
        ) : currentUser?.isAdmin ? (
          <div className="flex flex-1 flex-col">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <h1 className="font-serif text-3xl font-normal tracking-tight text-foreground">
                Articles &amp; Essays
              </h1>
              <form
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
                <label htmlFor="new-admin-username">New admin account username</label>
                <input
                  id='new-admin-username'
                  value={newAdminUsername}
                  onChange={(event) => setNewAdminUsername(event.target.value)}
                  required
                  disabled={isTransferring}
                />

                <Button
                  type='submit'
                  disabled={isTransferring || newAdminUsername.trim() === ""}
                >
                  {isTransferring ? "Transferring access..." : "Transfer admin access"}
                </Button>

                {transferError !== null && <p role='alert'>{transferError}</p>}
              </form>
              <Button
                onClick={() =>{
                  setEditingBlogId(null); // Resetting editingBlogId to null is the key: it switches the form back to create mode.
                  setEditorVersion((version) => version + 1);
                  setTitle("");
                  setDescription("");
                  setContentText("");
                  setCategory("");
                  setStatus("draft");
                  setIsFree(true);
                  setReadTimeText("1");
                  setPriceText("0");
                  setCurrency("ITX");
                  setImageFile(null);
                  setImageStorageId(null);
                  setCreateError(null);
                  setCreatedBlogId(null);
                  setIsFormOpen(true);
                }}
                type="button"
                className="self-start px-4 py-2 text-xs font-medium shadow-2xs sm:self-auto"
              >
                <Plus aria-hidden="true" className="size-3.5" />
                <span>Create New Blog</span>
              </Button>
            </div>

            {isFormOpen && (
              <div className="mt-8 rounded-xl border border-[#e8e6e0] bg-white p-6">
                <h2 className="mb-4 text-xl font-semibold">
                  {editingBlogId === null ? "Create a blog" : "Edit blog"}
                </h2>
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
                  <option value="archived">Archived</option>
                </select>

                <label className="mt-6 flex items-center gap-2 text-sm font-medium">
                  <input type="checkbox" checked={isFree} onChange={(event) => setIsFree(event.target.checked)} />
                  This blog is free
                </label>

                {/* reading time and price. */}
                <label htmlFor="blog-read-time" className="mb-2 mt-6 block text-sm font-medium">
                  Reading time in minutes
                </label>
                <input id='blog-read-time' type='number' min='1' step='1' value={readTimeText} onChange={(event) => setReadTimeText(event.target.value)} className="w-full rounded-lg border border-[#e8e6e0] px-3 py-2" />

                {!isFree && (
                  // {!isFree && (...)} means “show the price and currency inputs only when the free checkbox is not checked.”
                  // The database still needs priceAmount for free blogs,
                  // so we’ll send 0 for those when we wire up saving.
                  <>
                    <label htmlFor="blog-price" className="mb-2 mt-6 block text-sm font-medium">
                      Price amount
                    </label>
                    <input id='blog-price' type='number' min='1' step='1' value={priceText} onChange={(event) => setPriceText(event.target.value)} className="w-full rounded-lg border border-[#e8e6e0] px-3 py-2" />

                    <label htmlFor="blog-currency" className="mb-2 mt-6 block text-sm font-medium">
                      Currency
                    </label>
                    <input id='blog-currency' value={currency} onChange={(event) => setCurrency(event.target.value)} className="w-full rounded-lg border border-[e8e6e0] px-3 py-2" />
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
                  <img src={blogBeingEdited.coverImageUrl} alt={`Current cover for ${blogBeingEdited.title}`} className="mt-3 h-32 rounded-md-object-cover" />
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

            <div className="my-auto py-16">
              <section className="mt-10">
                <h2 className="mb-4 text-xl font-semibold">
                  Saved blogs
                </h2>
                <div className="mb-6 grid gap-4 sm:grid-cols-3">
                  <label>
                    Search title
                    <input type="search" value={titleSearch} onChange={(event) => setTitleSearch(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" placeholder='Type part of a title' />
                  </label>

                  <label>
                    Category
                    <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2">
                      <option value="all">All categories</option>
                      {adminCategories.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Status
                    <select value={statusFilter} onChange={(event) => {
                      const value = event.target.value;

                      if (
                        value === "all" ||
                        value === "draft" ||
                        value === "published" ||
                        value === "archived"
                      ) {
                        setStatusFilter(value);
                      }
                    }}
                      className='mt-1 w-full rounded-lg border px-3 py-2'
                    >
                      <option value="all">All statuses</option>
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="archived">Archived</option>
                    </select>
                  </label>
                </div>
                {adminBlogs === undefined ? (
                  <p>Loading saved blogs...</p>
                ) : adminBlogs.length === 0 ? (
                  <p>No blogs have been created yet.</p>
                ) : filteredAdminBlogs.length === 0 ? (
                  <p>No blogs match these filters.</p>
                ) : (
                  <div className="space-y-4">
                    {filteredAdminBlogs.map((blog) => (
                      <article key={blog._id} className="rounded-xl border p-4">
                        <div className="flex items-start gap-4">
                          {blog.coverImageUrl !== null && (
                            <img src={blog.coverImageUrl} alt="" className="h-20 w-28 rounded-md object-cover" />
                          )}

                          <div>
                            <h3 className="font-medium">{blog.title}</h3>
                            <p className="text-sm text-muted-foreground">
                              {blog.category} . {blog.status}
                            </p>
                            <p className="mt-1 text-sm">{blog.description}</p>

                            {/* What’s happening when you click it?
The button copies the chosen blog’s data into React state—the same state your form inputs already display. For example, setTitle(blog.title) fills the title input.

Two conversions are worth noticing:

blog.content.join("\n\n") turns the saved paragraph array back into text with blank lines between paragraphs.
String(blog.readTimeMinutes) converts a number into text because the form keeps number-input values as strings.
We clear the image selection because we haven’t chosen a replacement image. We’ll teach the save logic to keep the current image unless you upload a new one. */}
                            
                            
                            
                            {/* void means the click handler starts the async operation without returning its Promise to the button. The mutation will update Convex, and your existing live useQuery should refresh the list automatically. */}
                            {blog.status !== "archived" && 
                              (<Button
                              type='button'
                              onClick={() => {
                                const blogStatus = blog.status;
                                if (blogStatus === "archived") return;
                                // blog.status can be "draft", "published" or "archived",
                                // but setStatus accepts only the first two.
                                // The line if (blogStatus === "archived") return;
                                // leaves the function whenever it's archived.
                                // After that line, TypeScript knows blogStatus can only be
                                // "draft" or "published", so setStatus(blogStatus) is allowed.

                                setEditingBlogId(blog._id);
                                setRichContentHtml(
                                  blog.content
                                    .map((paragraph) => `<p>${paragraph}</p>`)
                                    .join(""),
                                );
                                setTitle(blog.title);
                                setDescription(blog.description);
                                setContentText(blog.content.join("\n\n"));
                                setCategory(blog.category);
                                setStatus(blogStatus);
                                setIsFree(blog.isFree);
                                setReadTimeText(String(blog.readTimeMinutes));
                                setPriceText(String(blog.priceAmount));
                                setCurrency(blog.currency);
                                setImageFile(null);
                                setImageStorageId(null);
                                setCreateError(null);
                                setCreatedBlogId(null);
                                setIsFormOpen(true);
                                
                              }}
                            >
                              Edit
                            </Button>)}

                            {blog.status === "archived" ? (
                              <Button
                              type='button'
                              disabled={isManagingBlog}
                              onClick={() =>
                                void manageBlog(blog._id, blog.title, "restore")
                              }
                              >
                                Restore
                              </Button>
                            ) : (
                              <Button
                              type='button'
                              disabled={isManagingBlog}
                              onClick={() =>
                                void manageBlog(blog._id, blog.title, "archive")
                              }
                              >
                                Archive
                              </Button>
                            )
                          }

                          <Button
                          type='button'
                          disabled={isManagingBlog}
                          onClick={() =>
                            void manageBlog(blog._id, blog.title, "delete")
                          }
                          >
                            Delete
                          </Button>



                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )
                }
              </section>
            </div>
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
