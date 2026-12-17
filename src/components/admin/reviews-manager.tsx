"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

type AdminReviewRow = {
  id: string;
  productId: string;
  productTitle: string;
  productSlug: string;
  authorName: string;
  rating: number;
  comment: string;
  isVerified: boolean;
  createdAt: string;
};

type ProductOption = {
  id: string;
  title: string;
  slug: string;
};

export function ReviewsManager({
  initialReviews,
  products,
}: {
  initialReviews: AdminReviewRow[];
  products: ProductOption[];
}) {
  const router = useRouter();
  const [reviews, setReviews] = useState<AdminReviewRow[]>(initialReviews);
  const [showForm, setShowForm] = useState(false);

  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [authorName, setAuthorName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [isVerified, setIsVerified] = useState(true);
  const [isSubmitting, setSubmitting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !authorName.trim() || comment.trim().length < 5) {
      toast.error("Select a product, enter an author name, and write at least 5 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          authorName: authorName.trim(),
          rating,
          comment: comment.trim(),
          isVerified,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? "Unable to publish review");
      }

      const nextRow: AdminReviewRow = {
        id: data.id,
        productId: data.productId,
        productTitle: data.product?.title ?? "Product",
        productSlug: data.product?.slug ?? "",
        authorName: data.authorName,
        rating: data.rating,
        comment: data.comment,
        isVerified: data.isVerified,
        createdAt: data.createdAt,
      };

      setReviews((prev) => [nextRow, ...prev]);
      setAuthorName("");
      setComment("");
      setRating(5);
      setShowForm(false);
      toast.success("Review published");
      router.refresh();
    } catch (error) {
      toast.error("Could not create review", {
        description: error instanceof Error ? error.message : "Something went wrong",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (review: AdminReviewRow) => {
    const confirmed = window.confirm(
      `Delete review by "${review.authorName}" on "${review.productTitle}"?`,
    );
    if (!confirmed) return;

    try {
      const res = await fetch(`/api/admin/reviews/${review.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Delete failed");
      }
      setReviews((prev) => prev.filter((r) => r.id !== review.id));
      toast.success("Review deleted");
      router.refresh();
    } catch (error) {
      toast.error("Delete failed", {
        description: error instanceof Error ? error.message : "Something went wrong",
      });
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
            Product Reviews
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Moderate customer reviews, remove spam, or publish reviews on any product directly.
          </p>
        </div>
        <Button
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex w-full items-center justify-center gap-2 bg-[#111827] text-white hover:bg-[#1F2937] sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          <span>{showForm ? "Close Form" : "Add Review"}</span>
        </Button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="space-y-5 rounded-xl border border-[#E5E7EB] bg-white p-6"
        >
          <h2 className="text-sm font-semibold text-[#111827]">
            Write a Review (No Purchase Required for Admin)
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="rev-product">Product</Label>
              <select
                id="rev-product"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm text-[#111827]"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="rev-author">Reviewer Name</Label>
              <Input
                id="rev-author"
                placeholder="e.g. Sarah M."
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <Label>Rating</Label>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`${star} stars`}
                    className="p-1"
                  >
                    <Star
                      className={`h-5 w-5 ${
                        star <= rating
                          ? "fill-[#111827] text-[#111827]"
                          : "text-[#D1D5DB]"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Label htmlFor="rev-verified" className="text-xs text-[#4B5563]">
                Mark as Verified Buyer
              </Label>
              <Switch
                id="rev-verified"
                checked={isVerified}
                onCheckedChange={setIsVerified}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="rev-comment">Review Comment</Label>
            <Textarea
              id="rev-comment"
              rows={4}
              placeholder="Write the product review..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              className="border-[#E5E7EB]"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-[#111827] text-white hover:bg-[#1F2937]"
            >
              {isSubmitting ? "Publishing..." : "Publish Review"}
            </Button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
        {reviews.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-[#111827]">No reviews yet</p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Customer reviews will appear here after purchase, or you can add one above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F3F4F6]">
            {reviews.map((review) => (
              <div
                key={review.id}
                className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="text-sm font-semibold text-[#111827]">
                      {review.authorName}
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-3.5 w-3.5 ${
                            s <= review.rating
                              ? "fill-[#111827] text-[#111827]"
                              : "text-[#D1D5DB]"
                          }`}
                        />
                      ))}
                    </span>
                    {review.isVerified && (
                      <span className="text-xs font-medium text-[#15803D]">Verified</span>
                    )}
                    <span className="text-xs text-[#9CA3AF]">
                      {new Date(review.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                  </div>

                  <p className="text-xs text-[#6B7280]">
                    Product:{" "}
                    <Link
                      href={`/products/${review.productSlug}`}
                      className="font-medium text-[#111827] hover:underline"
                    >
                      {review.productTitle}
                    </Link>
                  </p>

                  <p className="text-sm leading-relaxed text-[#374151]">{review.comment}</p>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDelete(review)}
                  className="self-end text-xs text-[#6B7280] hover:text-red-600 sm:self-start"
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
