import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PILOT_CHECKOUT } from "@/lib/checkout-constraints";
import { MyListClient, type MyListItem } from "./my-list-client";

vi.mock("./actions", () => ({ removeBookmark: vi.fn(), saveBookmark: vi.fn() }));

const item: MyListItem = {
  resourceId: 5, slug: "spotify-premium-student", name: "Spotify", tagline: null, url: "https://www.spotify.com/student/",
  hasStaticClaimUrl: true, deadline: null, resourceStatus: "active", status: "interested", savedAt: 0,
};

describe("MyListClient checkout note", () => {
  it("shows a reviewed requirement and links to its source and date", () => {
    render(<MyListClient items={[{ ...item, checkoutConstraints: PILOT_CHECKOUT["spotify-premium-student"] }]} />);
    expect(screen.getByText(/^Checkout: Your account country or region must match/)).not.toBeNull();
    expect(screen.getByRole("link", { name: "Source and date for Spotify" }).getAttribute("href")).toBe(
      "/r/spotify-premium-student#checkout",
    );
  });

  it("shows nothing when nobody has reviewed it", () => {
    render(<MyListClient items={[{ ...item, checkoutConstraints: null }]} />);
    expect(screen.queryByText(/Checkout/)).toBeNull();
  });
});
