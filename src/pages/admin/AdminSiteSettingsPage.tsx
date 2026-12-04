import { useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import heroFallback from "@/assets/hero.png";
import { Link } from "../../navigation/RouterContext";
import { PATHS } from "../../navigation/paths";

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

export function AdminSiteSettingsPage() {
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth();
  const currentUser = useQuery(
    api.users.currentUser,
    isAuthenticated ? {} : "skip",
  );
  const isAdmin = isAuthenticated && currentUser?.isAdmin === true;
  const isCheckingAdmin =
    isAuthLoading || (isAuthenticated && currentUser === undefined);
  const heroImageUrl = useQuery(api.siteSettings.getHomepageHeroImage, {});
  const generateUploadUrl = useMutation(
    api.siteSettings.generateHeroImageUploadUrl,
  );
  const saveHeroImage = useMutation(api.siteSettings.saveHomepageHeroImage);

  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSaveImage = async () => {
    setError(null);
    setSuccess(null);

    if (!selectedImage) {
      setError("Choose an image first.");
      return;
    }

    if (!selectedImage.type.startsWith("image/")) {
      setError("Choose an image file.");
      return;
    }

    if (selectedImage.size > MAX_IMAGE_SIZE_BYTES) {
      setError("Choose an image smaller than 5 MB.");
      return;
    }

    setIsSaving(true);
    try {
      const uploadUrl = await generateUploadUrl({});
      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": selectedImage.type },
        body: selectedImage,
      });

      if (!response.ok) {
        throw new Error("The image upload failed. Try again.");
      }

      const result: unknown = await response.json();
      if (
        typeof result !== "object" ||
        result === null ||
        !("storageId" in result) ||
        typeof result.storageId !== "string"
      ) {
        throw new Error("The upload did not return an image ID.");
      }

      await saveHeroImage({
        imageId: result.storageId as Id<"_storage">,
      });
      setSelectedImage(null);
      setSuccess("Homepage photo saved.");
    } catch (saveError) {
      setError(
        saveError instanceof ConvexError && typeof saveError.data === "string"
          ? saveError.data
          : saveError instanceof Error
            ? saveError.message
            : "Could not save the homepage photo.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Admin portal
        </p>
        <h1 className="mt-2 font-serif text-3xl tracking-tight">
          Homepage settings
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Change the founders’ photo shown in the homepage hero section.
        </p>
      </div>

      <div className="rounded-2xl border border-[#e8e6e0] bg-white p-5 shadow-sm sm:p-8">
        <h2 className="font-serif text-xl font-medium">Homepage hero photo</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          This image is shared with every visitor and remains saved after you
          leave the page.
        </p>

        <img
          src={heroImageUrl ?? heroFallback}
          alt="Current homepage founders"
          className="mt-5 aspect-[4/5] w-full max-w-xs rounded-xl object-cover shadow-sm"
        />

        <label
          htmlFor="homepage-hero-image"
          className="mb-2 mt-6 block text-sm font-medium"
        >
          Choose a replacement image
        </label>
        <input
          id="homepage-hero-image"
          type="file"
          accept="image/*"
          onChange={(event) =>
            setSelectedImage(event.currentTarget.files?.[0] ?? null)
          }
          className="block w-full text-sm"
        />
        {selectedImage && (
          <p className="mt-2 text-sm text-muted-foreground">
            Selected: {selectedImage.name}
          </p>
        )}

        {isCheckingAdmin ? (
          <p className="mt-4 text-sm text-muted-foreground" role="status">
            Checking admin access...
          </p>
        ) : !isAuthenticated ? (
          <p className="mt-4 text-sm text-amber-800">
            This browser is signed out.{" "}
            <Link
              to={PATHS.ADMIN_BLOGS}
              className="underline underline-offset-2"
            >
              Go to admin sign-in
            </Link>
            , then return here.
          </p>
        ) : !isAdmin ? (
          <p className="mt-4 text-sm text-amber-800">
            You’re signed in, but this account doesn’t have admin access.
          </p>
        ) : null}
        {error !== null && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}
        {success !== null && (
          <p role="status" className="mt-4 text-sm text-green-700">
            {success}
          </p>
        )}

        <Button
          type="button"
          onClick={handleSaveImage}
          disabled={!selectedImage || isSaving || !isAdmin}
          className="mt-5"
        >
          {isSaving ? "Uploading and saving..." : "Save homepage photo"}
        </Button>
      </div>
    </section>
  );
}
