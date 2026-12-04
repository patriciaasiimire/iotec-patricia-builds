import { LogOut, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Link, NavLink, useNavigate } from '../navigation/RouterContext'
import { ADMIN_NAV_ITEMS, PATHS } from '../navigation/paths'

import { useRef, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'

export function AdminSidebar() {
  const navigate = useNavigate()

  const currentUser = useQuery(api.users.currentUser, {});
  const generateUploadUrl = useMutation(api.users.generateProfileImageUploadUrl);
  const saveProfileImage = useMutation(api.users.saveProfileImage);

  const profileImageInput = useRef<HTMLInputElement>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [profileImageError, setProfileImageError] = useState<string | null>(null);

  const handleProfileImageChange = async (file: File | null) => {
    setProfileImageError(null);

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setProfileImageError("Choose an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileImageError("Choose an image smaller than 5 MB.");
      return;
    }

    setIsUploadingPhoto(true);

    try {
      const uploadUrl = await generateUploadUrl({});
      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: { "COntent-Type": file.type },
        body: file,
      });
      if (!response.ok) {
        throw new Error("The photo upload failed. Try again.");
      }

      const result: unknown = await response.json();
      if (
        typeof result !== "object" ||
        result === null ||
        !("storageId" in result) ||
        typeof result.storageId !== "string"
      ) {
        throw new Error("The upload did not return a photo ID.");
      }

      await saveProfileImage({
        profileImageId: result.storageId as Id<"_storage">,
      });
    } catch (error) {
      setProfileImageError(
        error instanceof ConvexError && typeof error.data === "string"
          ? error.data
          : error instanceof Error
            ? error.message
            : "Could not save the profile photo."
      );
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  return (
    <aside className="sticky top-0 flex h-dvh w-60 shrink-0 flex-col justify-between border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      <div>
        <div className="px-5 pt-6 pb-5">
          <Link
            to={PATHS.LANDING}
            className="flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring"
          >
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded bg-primary font-serif text-[10px] font-semibold tracking-wider text-primary-foreground"
            >
              TPC
            </span>
            <span className="min-w-0">
              <span className="block font-serif text-[16px] leading-snug font-medium tracking-tight text-sidebar-foreground">
                The Pearl Compass
              </span>
              <span className="mt-0.5 block text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                Admin Dashboard
              </span>
            </span>
          </Link>
        </div>

        <nav aria-label="Admin" className="mt-1 px-3">
          <ul className="space-y-1">
            {ADMIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon

              return (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring ${isActive
                        ? 'bg-sidebar-primary font-medium text-sidebar-primary-foreground shadow-2xs'
                        : 'font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          aria-hidden="true"
                          className={`size-4 shrink-0 ${isActive
                            ? 'text-sidebar-primary-foreground/90'
                            : 'text-muted-foreground'
                            }`}
                        />
                        <span>{item.label}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>

      <div className="p-3">
        <div className="flex items-center justify-between gap-2.5 rounded-lg border border-sidebar-border bg-sidebar-accent px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">

            {/* Change profile photo button */}
            <button
              type="button"
              disabled={isUploadingPhoto || currentUser?.isAdmin !== true}
              onClick={() => profileImageInput.current?.click()}
              aria-label='Change profile photo'
              className='fles size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-primary-foreground disabled:opacity-60'
            >
              {currentUser?.profileImageUrl ? (
                <img src={currentUser.profileImageUrl} alt="Admin profile photo" className="size-full object-cover" />
              ) : (
                <User aria-hidden="true" className='size-4' />
              )}
            </button>

            <div className="min-w-0">
              <p className="truncate text-xs leading-tight font-semibold text-sidebar-foreground">
                Admin
              </p>
              <p className="truncate text-[11px] leading-tight text-muted-foreground">
                Publication account
              </p>
              <button
                type="button"
                disabled={isUploadingPhoto || currentUser?.isAdmin !== true}
                onClick={() => profileImageInput.current?.click()}
                className="mt-1 text-[11px] text-muted-foreground underline disabled:opacity-60"
              >
                {isUploadingPhoto ? "Uploading photo..." : "Change photo"}
              </button>
            </div>

            <input
              ref={profileImageInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0] ?? null;
                event.currentTarget.value = "";
                void handleProfileImageChange(file);
              }}
            />

            {profileImageError !== null && (
              <p role="alert" className="mt-2 text-xs text-red-700">
                {profileImageError}
              </p>
            )}
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => navigate(PATHS.LANDING)}
            aria-label="Exit Admin Dashboard to Landing Page"
            className="shrink-0 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <LogOut aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </div>
    </aside>
  )
}