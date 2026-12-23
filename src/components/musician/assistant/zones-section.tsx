"use client";

import { Button, Input } from "@heroui/react";
import { Icon } from "@iconify/react";
import CoverageRadiusMap from "@/components/ui/coverage-radius-map";
import { SectionCard } from "./shared";
import { MAX_ZONES, type TrainingDraft, type ZoneDraft } from "./training-draft";

export default function ZonesSection({
  draft,
  city,
  onChange,
}: {
  draft: TrainingDraft;
  city: string;
  onChange: (patch: Partial<TrainingDraft>) => void;
}) {
  const setZone = (index: number, patch: Partial<ZoneDraft>) =>
    onChange({
      zone_surcharges: draft.zone_surcharges.map((z, i) =>
        i === index ? { ...z, ...patch } : z,
      ),
    });

  return (
    <div className="flex flex-col gap-4">
      <SectionCard
        title="Zonas donde tocas"
        icon="lucide:map-pin"
        subtitle="Escribe distritos o ciudades y cuánto sumas por movilidad. Si el evento es en otro lugar, tu asistente guarda los datos y te avisa."
      >
        {draft.zone_surcharges.length === 0 && (
          <p className="text-sm text-default-500">
            Todavía no agregaste zonas.
          </p>
        )}
        <ul className="flex flex-col gap-2.5">
          {draft.zone_surcharges.map((zone, index) => (
            <li
              key={zone.key}
              className="grid grid-cols-[minmax(0,1fr)_minmax(6.5rem,9rem)_2.75rem] items-center gap-2"
            >
              <Input
                label="Distrito o ciudad"
                size="sm"
                variant="bordered"
                maxLength={120}
                value={zone.zone}
                onValueChange={(value) => setZone(index, { zone: value })}
              />
              <Input
                label="Recargo (S/)"
                type="number"
                inputMode="decimal"
                min={0}
                size="sm"
                variant="bordered"
                value={zone.surcharge}
                onValueChange={(surcharge) => setZone(index, { surcharge })}
              />
              <Button
                isIconOnly
                color="danger"
                variant="light"
                className="size-11 min-w-11"
                aria-label={`Eliminar zona ${zone.zone || index + 1}`}
                onPress={() =>
                  onChange({
                    zone_surcharges: draft.zone_surcharges.filter(
                      (_, i) => i !== index,
                    ),
                  })
                }
              >
                <Icon icon="lucide:trash-2" width={17} />
              </Button>
            </li>
          ))}
        </ul>
        <div>
          <Button
            variant="flat"
            color="primary"
            className="min-h-11 font-semibold"
            isDisabled={draft.zone_surcharges.length >= MAX_ZONES}
            startContent={<Icon icon="lucide:plus" width={16} />}
            onPress={() =>
              onChange({
                zone_surcharges: [
                  ...draft.zone_surcharges,
                  {
                    key: `zona-nueva-${Date.now()}`,
                    zone: "",
                    surcharge: "",
                    distance_km: null,
                  },
                ],
              })
            }
          >
            Agregar zona
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        title="Cobertura por distancia"
        icon="lucide:radar"
        subtitle="Marca tu punto de partida y hasta cuántos kilómetros llegas. Si la dirección del evento se ubica en el mapa, manda esta distancia y no la lista de zonas."
      >
        <CoverageRadiusMap
          centerLat={draft.coverage.lat}
          centerLng={draft.coverage.lng}
          rings={draft.coverage.rings}
          defaultCityQuery={city}
          onChange={(next) =>
            onChange({
              coverage: {
                lat: next.centerLat,
                lng: next.centerLng,
                rings: next.rings,
              },
            })
          }
        />
      </SectionCard>
    </div>
  );
}
