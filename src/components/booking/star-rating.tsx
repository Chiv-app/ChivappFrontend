import { Icon } from "@iconify/react";

const LABELS = ["Muy mal", "Mal", "Regular", "Bien", "Excelente"];

/** Cinco estrellas que se eligen con un toque o con las flechas del teclado. */
export default function StarRating({
    value,
    onChange,
    label,
    isDisabled = false,
}: {
    value: number;
    onChange: (value: number) => void;
    label: string;
    isDisabled?: boolean;
}) {
    return (
        <fieldset disabled={isDisabled} className="flex flex-col items-center gap-1">
            <legend className="sr-only">{label}</legend>
            <div className="flex items-center">
                {LABELS.map((text, index) => {
                    const star = index + 1;
                    return (
                        <label
                            key={star}
                            className="flex size-11 cursor-pointer items-center justify-center rounded-xl has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus"
                        >
                            <input
                                type="radio"
                                name={label}
                                value={star}
                                checked={value === star}
                                onChange={() => onChange(star)}
                                className="sr-only"
                                aria-label={`${star} de 5: ${text}`}
                            />
                            <Icon
                                icon={star <= value ? "material-symbols:star-rounded" : "material-symbols:star-outline-rounded"}
                                width={34}
                                className={star <= value ? "text-warning" : "text-default-400"}
                                aria-hidden="true"
                            />
                        </label>
                    );
                })}
            </div>
            <p className="text-xs font-semibold text-default-600" aria-hidden="true">
                {LABELS[value - 1]}
            </p>
        </fieldset>
    );
}
