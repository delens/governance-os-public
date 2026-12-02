import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OwnerPicker } from "@/components/gov/OwnerPicker";
import { createBlankModel } from "@/domain/seed";
import { useGov } from "@/store/model";

afterEach(() => cleanup());

beforeEach(() => {
  useGov.setState({ model: createBlankModel() });
});

describe("owner picker", () => {
  it("groups starter roles and can add a new role from the dropdown", () => {
    const onChange = vi.fn();
    render(<OwnerPicker m={useGov.getState().model} value={undefined} onChange={onChange} label="Owner" />);
    fireEvent.click(screen.getByRole("button", { name: "Owner" }));
    expect(screen.getByText("Leadership")).toBeInTheDocument();
    expect(screen.getByText("Data owners")).toBeInTheDocument();
    expect(screen.getByText("Chief Data Officer")).toBeInTheDocument();
    expect(screen.getAllByText("Assign a person").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /Add a role/i }));
    fireEvent.change(screen.getByPlaceholderText(/For example/i), { target: { value: "Marketing data owner" } });
    fireEvent.click(screen.getByRole("button", { name: "Add role" }));
    expect(onChange).toHaveBeenCalled();
    const id = onChange.mock.calls[0]?.[0] as string;
    expect(id).toBeTruthy();
    const role = useGov.getState().model.roles.find((r) => r.id === id);
    expect(role?.name).toBe("Marketing data owner");
    expect(role?.template).toBe(true);
  });
});
