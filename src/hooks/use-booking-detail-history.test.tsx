import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useBookingDetailHistory } from "./use-booking-detail-history";

function setup(width: number) {
    window.innerWidth = width;
    const setIsSheetOpen = vi.fn();
    const { result } = renderHook(() =>
        useBookingDetailHistory({ pathname: "/musician/bookings", isSheetOpen: false, setIsSheetOpen }),
    );
    return { result, setIsSheetOpen };
}

describe("useBookingDetailHistory", () => {
    beforeEach(() => window.history.replaceState(null, "", "/musician/bookings"));
    afterEach(() => vi.restoreAllMocks());

    it("en el celular agrega una entrada y «atrás» cierra el detalle", () => {
        const push = vi.spyOn(window.history, "pushState");
        const { result, setIsSheetOpen } = setup(375);
        act(() => result.current.syncUrl("b1"));
        expect(push).toHaveBeenCalledTimes(1);
        expect(window.location.search).toBe("?id=b1");

        act(() => void window.dispatchEvent(new PopStateEvent("popstate")));
        expect(setIsSheetOpen).toHaveBeenCalledWith(false);
    });

    it("al cerrar con el botón retira la entrada que agregó, una sola vez", () => {
        const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
        const { result } = setup(375);
        act(() => result.current.handleSheetOpenChange(false));
        expect(back).not.toHaveBeenCalled();
        act(() => result.current.syncUrl("b1"));
        act(() => result.current.handleSheetOpenChange(false));
        act(() => result.current.handleSheetOpenChange(false));
        expect(back).toHaveBeenCalledTimes(1);
    });

    it("en escritorio no llena el historial", () => {
        const push = vi.spyOn(window.history, "pushState");
        const { result } = setup(1280);
        act(() => result.current.syncUrl("b1"));
        expect(push).not.toHaveBeenCalled();
        expect(window.location.search).toBe("?id=b1");
    });
});

it("al cerrar un detalle abierto por enlace, la dirección vuelve a la lista", () => {
    window.history.replaceState(null, "", "/musician/bookings?id=x");
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    const { result } = setup(375);
    act(() => result.current.handleSheetOpenChange(false));
    expect(window.location.search).toBe("");
    expect(back).not.toHaveBeenCalled();
});
