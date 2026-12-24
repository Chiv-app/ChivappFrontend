import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MapLocation } from "@/lib/geocoding";

const {
    reverseGeocodeMock,
    searchPlacesMock,
    setViewMock,
    invalidateSizeMock,
    mapClickState,
    markerDragState,
} = vi.hoisted(() => ({
    reverseGeocodeMock: vi.fn(),
    searchPlacesMock: vi.fn(),
    setViewMock: vi.fn(),
    invalidateSizeMock: vi.fn(),
    mapClickState: {
        handler: null as ((event: { latlng: { lat: number; lng: number } }) => void) | null,
    },
    markerDragState: {
        dragend: null as ((event: { target: { getLatLng: () => { lat: number; lng: number } } }) => void) | null,
    },
}));

vi.mock("./google-maps-shell", () => ({
    GoogleMapsShell: ({
        children,
    }: {
        children: (cfg: { mapId: string }) => React.ReactNode;
    }) => <>{children({ mapId: "TEST_MAP_ID" })}</>,
}));

vi.mock("@vis.gl/react-google-maps", () => ({
    Map: ({
        children,
        onClick,
    }: {
        children: React.ReactNode;
        onClick?: (ev: { detail: { latLng: { lat: number; lng: number } } }) => void;
    }) => {
        mapClickState.handler = onClick
            ? (event) => onClick({ detail: { latLng: event.latlng } })
            : null;
        return <div data-testid="google-map">{children}</div>;
    },
    AdvancedMarker: ({
        position,
        onDragEnd,
        children,
    }: {
        position: { lat: number; lng: number };
        onDragEnd?: (ev: { latLng: { lat: () => number; lng: () => number } }) => void;
        children?: React.ReactNode;
    }) => {
        markerDragState.dragend = onDragEnd
            ? (event) => {
                  const pos = event.target.getLatLng();
                  onDragEnd({ latLng: { lat: () => pos.lat, lng: () => pos.lng } });
              }
            : null;
        return (
            <div
                data-testid="map-marker"
                data-lat={position.lat}
                data-lng={position.lng}
            >
                {children}
            </div>
        );
    },
    Pin: () => <div data-testid="map-pin" />,
    useMap: () => ({
        setCenter: setViewMock,
        setZoom: invalidateSizeMock,
        getZoom: () => 12,
    }),
}));

vi.mock("@/lib/geocoding", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/lib/geocoding")>();
    return {
        ...actual,
        reverseGeocode: (...args: unknown[]) => reverseGeocodeMock(...args),
        searchPlaces: (...args: unknown[]) => searchPlacesMock(...args),
    };
});

import LocationMapPicker from "./location-map-picker";
import { buildPeruvianSearchQueries } from "@/lib/server/geocoding";

describe("LocationMapPicker", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mapClickState.handler = null;
        markerDragState.dragend = null;
    });

    it("captures coordinates immediately on map click before reverseGeocode resolves and does not trigger searchPlaces", async () => {
        let resolveGeo!: (loc: MapLocation | null) => void;
        reverseGeocodeMock.mockReturnValueOnce(
            new Promise<MapLocation | null>((resolve) => {
                resolveGeo = resolve;
            }),
        );

        const onChange = vi.fn();
        render(<LocationMapPicker value={null} onChange={onChange} />);

        expect(mapClickState.handler).not.toBeNull();
        mapClickState.handler?.({
            latlng: { lat: -12.1219874, lng: -77.0298761 },
        });

        // Immediately called before reverseGeocode resolves
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenLastCalledWith({
            lat: -12.121987,
            lng: -77.029876,
            address: "Ubicación marcada (-12.12199, -77.02988)",
            city: null,
        });

        // Now resolve reverseGeocode
        resolveGeo({
            lat: -12.121987,
            lng: -77.029876,
            address: "Av. José Larco 812, Miraflores",
            city: "Miraflores",
        });

        await waitFor(() => {
            expect(onChange).toHaveBeenLastCalledWith({
                lat: -12.121987,
                lng: -77.029876,
                address: "Av. José Larco 812, Miraflores",
                city: "Miraflores",
            });
        });

        expect(searchPlacesMock).not.toHaveBeenCalled();
    });

    it("falls back gracefully when reverseGeocode rejects and updates coordinates on marker drag", async () => {
        reverseGeocodeMock.mockRejectedValueOnce(new Error("Network failure"));

        const onChange = vi.fn();
        const initial: MapLocation = {
            lat: -12.0464,
            lng: -77.0428,
            address: "Plaza Mayor de Lima",
            city: "Lima",
        };
        render(<LocationMapPicker value={initial} onChange={onChange} />);

        expect(markerDragState.dragend).not.toBeNull();
        markerDragState.dragend?.({
            target: {
                getLatLng: () => ({ lat: -12.0951234, lng: -77.0354321 }),
            },
        });

        await waitFor(() => {
            expect(onChange).toHaveBeenLastCalledWith({
                lat: -12.095123,
                lng: -77.035432,
                address: "Ubicación marcada (-12.09512, -77.03543)",
                city: "Lima",
            });
        });
    });

    it("keeps pin coordinates when user refines the address text in the search input", async () => {
        searchPlacesMock.mockResolvedValue([]);
        const user = userEvent.setup();
        const onChange = vi.fn();
        const initial: MapLocation = {
            lat: -12.111222,
            lng: -77.033444,
            address: "Av. Arequipa 1200",
            city: "Lince",
        };

        render(<LocationMapPicker value={initial} onChange={onChange} />);

        const input = screen.getByLabelText(/Dirección exacta o enlace de Maps/i);
        await user.clear(input);
        await user.type(input, "Av. Arequipa 1200, Dpto 402");

        expect(onChange).toHaveBeenLastCalledWith({
            lat: -12.111222,
            lng: -77.033444,
            address: "Av. Arequipa 1200, Dpto 402",
            city: "Lince",
        });
    });

    it("geocodes and moves pin when user searches a new address and presses Enter even if a pin already existed", async () => {
        searchPlacesMock.mockResolvedValue([
            {
                lat: -16.398866,
                lng: -71.536961,
                address: "Plaza de Armas, Arequipa",
                city: "Arequipa",
            },
        ]);
        const user = userEvent.setup();
        const onChange = vi.fn();
        const initial: MapLocation = {
            lat: -13.1631,
            lng: -74.2236,
            address: "Dirección anterior",
            city: "Ayacucho",
        };

        render(<LocationMapPicker value={initial} onChange={onChange} />);

        const input = screen.getByLabelText(/Dirección exacta o enlace de Maps/i);
        await user.clear(input);
        await user.type(input, "Plaza de Armas Arequipa{Enter}");

        await waitFor(() => {
            expect(onChange).toHaveBeenLastCalledWith({
                lat: -16.398866,
                lng: -71.536961,
                address: "Plaza de Armas Arequipa",
                city: "Arequipa",
            });
        });
    });

    it("auto-geocodes prefilled address when coordinates are NaN", async () => {
        searchPlacesMock.mockResolvedValueOnce([
            {
                lat: -12.1215,
                lng: -77.0301,
                address: "Avenida José Larco 450, Miraflores, Lima",
                city: "Miraflores",
            },
        ]);
        const onChange = vi.fn();
        const prefilled: MapLocation = {
            lat: Number.NaN,
            lng: Number.NaN,
            address: "Av. Larco 450",
            city: "Miraflores",
        };

        render(<LocationMapPicker value={prefilled} onChange={onChange} />);

        await waitFor(() => {
            expect(searchPlacesMock).toHaveBeenCalledWith("Av. Larco 450, Miraflores");
            expect(onChange).toHaveBeenCalledWith({
                lat: -12.1215,
                lng: -77.0301,
                address: "Av. Larco 450",
                city: "Miraflores",
            });
        });
    });

    it("builds progressive Peruvian search query fallbacks for Google Geocoding", () => {
        const queries = buildPeruvianSearchQueries(
            "Av. Mcal. Cáceres 820, Dpto 302, Urb. Jardín, Huamanga (Frente al parque)",
        );
        expect(queries[0]).toBe(
            "Av. Mcal. Cáceres 820, Dpto 302, Urb. Jardín, Huamanga (Frente al parque)",
        );
        expect(queries).toContain(
            "Avenida Mariscal Cáceres 820, Jardín, Huamanga",
        );
        expect(queries).toContain(
            "Avenida Mariscal Cáceres, Jardín, Huamanga",
        );
        expect(queries).toContain("Huamanga");
    });
});
