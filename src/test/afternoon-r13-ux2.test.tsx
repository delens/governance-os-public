import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const mobile = { value: false };
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => mobile.value }));

import { PhoneCollapse } from "@/components/gov/PhoneCollapse";
import { EmptyState } from "@/components/gov/help";
import { emptyIcon } from "@/components/gov/empty-icons";
import { Users, BookOpen, Inbox, Search } from "lucide-react";

describe("PhoneCollapse", () => {
  it("shows everything on a wide screen, with no toggle", () => {
    mobile.value = false;
    render(<PhoneCollapse id="a" label="Section A"><p>inside</p></PhoneCollapse>);
    expect(screen.getByText("inside")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("starts folded on a phone and opens on tap", () => {
    mobile.value = true;
    render(<PhoneCollapse id="b" label="Section B" summary="3 things"><p>inside</p></PhoneCollapse>);
    expect(screen.queryByText("inside")).toBeNull();
    expect(screen.getByText("3 things")).toBeTruthy();
    const btn = screen.getByRole("button", { name: /Section B/ });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(btn);
    expect(screen.getByText("inside")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Hide: Section B/ }).getAttribute("aria-expanded")).toBe("true");
  });
  it("stays open when forced (arrived through a filter link)", () => {
    mobile.value = true;
    render(<PhoneCollapse id="c" label="Section C" forceOpen><p>inside</p></PhoneCollapse>);
    expect(screen.getByText("inside")).toBeTruthy();
  });
});

describe("EmptyState", () => {
  it("picks a picture from the title and shows one action", () => {
    expect(emptyIcon("No roles yet")).toBe(Users);
    expect(emptyIcon("No glossary terms yet")).toBe(BookOpen);
    expect(emptyIcon("No term matches")).toBe(Search);
    expect(emptyIcon("Something else")).toBe(Inbox);
    render(<EmptyState title="No roles yet" body="Add one." action={<button>Add a role</button>} />);
    expect(screen.getByTestId("empty-state").querySelector("svg")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add a role" })).toBeTruthy();
  });
});
