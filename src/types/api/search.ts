export type MusicianSearchFilters = {
    city?: string | null;
    genres?: string[] | null;
    instruments?: string[] | null;
    min_price_per_event?: number | null;
    max_price_per_event?: number | null;
    available_date?: string | null;
    profile_type?: "solo" | "group" | null;
    event_types?: string[] | null;
    sort_by?: "recommended" | "price_asc" | "price_desc" | "rating_desc";
    skip?: number;
    limit?: number;
};

export type MusicianSearchResult = {
    musician_id: string;
    user_id: string;
    slug?: string | null;
    stage_name: string;
    city: string | null;
    zone: string | null;
    genres: string[] | null;
    instruments: string[] | null;
    price_per_event: number | null;
    price_per_hour?: number | null;
    availability_type?: "hourly" | "per_event" | "both" | null;
    rating_avg: number | null;
    rating_count: number | null;
    main_image_url: string | null;
    is_verified: boolean;
    profile_type?: "solo" | "group";
    group_size?: string | null;
};
