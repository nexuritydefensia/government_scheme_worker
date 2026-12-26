
// ==========================================
// Welfare Information Enquiry Center
// Cloudflare Worker + D1
// Mandatory GPS registration
// ==========================================

const ALLOWED_SCHEMES = [
    "Annan Seer Thittam",
    "Thaimaaman Thanga Mothiram",
    "Other Welfare Enquiry"
];

const ALLOWED_AGE_GROUPS = [
    "Baby (0-2 years)",
    "Child (3-12 years)",
    "Teenager (13-17 years)",
    "Adult (18-59 years)",
    "Senior Citizen (60+ years)"
];

const ALLOWED_GENDERS = [
    "Male",
    "Female",
    "Other",
    "Prefer not to say"
];

// ------------------------------------------
// JSON response helper
// ------------------------------------------

function jsonResponse(data, status, origin) {

    return new Response(JSON.stringify(data), {

        status,

        headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Vary": "Origin",
            "Cache-Control": "no-store"
        }
    });
}

// ------------------------------------------
// Main Worker
// ------------------------------------------

export default {

    async fetch(request, env) {

        const allowedOrigin = env.ALLOWED_ORIGIN;
        const requestOrigin = request.headers.get("Origin");

        // Validate website origin
        if (!allowedOrigin || requestOrigin !== allowedOrigin) {

            return new Response(
                JSON.stringify({
                    success: false,
                    message: "Origin not allowed."
                }),
                {
                    status: 403,
                    headers: {
                        "Content-Type": "application/json"
                    }
                }
            );
        }

        // Handle CORS preflight
        if (request.method === "OPTIONS") {

            return new Response(null, {
                status: 204,
                headers: {
                    "Access-Control-Allow-Origin": allowedOrigin,
                    "Access-Control-Allow-Methods": "POST, OPTIONS",
                    "Access-Control-Allow-Headers": "Content-Type",
                    "Access-Control-Max-Age": "86400",
                    "Vary": "Origin"
                }
            });
        }

        const url = new URL(request.url);

        // Only allow registration endpoint
        if (url.pathname !== "/api/register") {

            return jsonResponse({
                success: false,
                message: "API endpoint not found."
            }, 404, allowedOrigin);
        }

        // Only POST allowed
        if (request.method !== "POST") {

            return jsonResponse({
                success: false,
                message: "Method not allowed."
            }, 405, allowedOrigin);
        }

        try {

            // Check D1 binding
            if (!env.DB) {

                throw new Error("D1 database binding DB is missing.");
            }

            // Parse request
            const data = await request.json();

            const {
                schemeName,
                guardianName,
                phone,
                ageGroup,
                gender,
                district,
                address,
                education,
                dataConsent,
                guardianConsent,
                gpsConsent,
                location
            } = data;

            // ----------------------------------
            // Scheme validation
            // ----------------------------------

            if (!ALLOWED_SCHEMES.includes(schemeName)) {

                return jsonResponse({
                    success: false,
                    message: "Please select a valid welfare scheme."
                }, 400, allowedOrigin);
            }

            // ----------------------------------
            // Guardian name validation
            // ----------------------------------

            if (
                typeof guardianName !== "string" ||
                guardianName.trim().length < 2 ||
                guardianName.trim().length > 80
            ) {

                return jsonResponse({
                    success: false,
                    message: "Please enter a valid guardian name."
                }, 400, allowedOrigin);
            }

            // ----------------------------------
            // Phone validation
            // ----------------------------------

            if (
                typeof phone !== "string" ||
                !/^[6-9][0-9]{9}$/.test(phone.trim())
            ) {

                return jsonResponse({
                    success: false,
                    message: "Please enter a valid 10-digit mobile number."
                }, 400, allowedOrigin);
            }

            // ----------------------------------
            // Age group validation
            // ----------------------------------

            if (!ALLOWED_AGE_GROUPS.includes(ageGroup)) {

                return jsonResponse({
                    success: false,
                    message: "Please select a valid age group."
                }, 400, allowedOrigin);
            }

            // ----------------------------------
            // Gender validation
            // ----------------------------------

            if (!ALLOWED_GENDERS.includes(gender)) {

                return jsonResponse({
                    success: false,
                    message: "Please select a valid gender."
                }, 400, allowedOrigin);
            }

            // ----------------------------------
            // District validation
            // ----------------------------------

            if (
                typeof district !== "string" ||
                district.trim().length < 2 ||
                district.trim().length > 50
            ) {

                return jsonResponse({
                    success: false,
                    message: "Please enter a valid district."
                }, 400, allowedOrigin);
            }

            // ----------------------------------
            // Optional text fields
            // ----------------------------------

            const safeAddress =
                typeof address === "string" ? address.trim() : "";

            const safeEducation =
                typeof education === "string" ? education.trim() : "";

            if (safeAddress.length > 500 || safeEducation.length > 60) {

                return jsonResponse({
                    success: false,
                    message: "One or more fields are too long."
                }, 400, allowedOrigin);
            }

            // ----------------------------------
            // Consent validation
            // ----------------------------------

            if (dataConsent !== true) {

                return jsonResponse({
                    success: false,
                    message: "Data consent is required."
                }, 400, allowedOrigin);
            }

            if (guardianConsent !== true) {

                return jsonResponse({
                    success: false,
                    message: "Guardian consent is required."
                }, 400, allowedOrigin);
            }

            if (gpsConsent !== true) {

                return jsonResponse({
                    success: false,
                    message: "GPS consent is required."
                }, 400, allowedOrigin);
            }

            // ----------------------------------
            // Mandatory GPS validation
            // ----------------------------------

            if (
                !location ||
                !Number.isFinite(location.latitude) ||
                !Number.isFinite(location.longitude) ||
                !Number.isFinite(location.accuracy) ||
                location.latitude < -90 ||
                location.latitude > 90 ||
                location.longitude < -180 ||
                location.longitude > 180 ||
                location.accuracy <= 0
            ) {

                return jsonResponse({
                    success: false,
                    message: "Valid GPS coordinates are required. Please enable location and try again."
                }, 400, allowedOrigin);
            }

            const latitude = location.latitude;
            const longitude = location.longitude;
            const accuracy = location.accuracy;

            // ----------------------------------
            // Insert registration into D1
            // ----------------------------------

            const result = await env.DB.prepare(`
                INSERT INTO registrations (
                    scheme_name,
                    guardian_name,
                    phone,
                    age_group,
                    gender,
                    district,
                    address,
                    education,
                    data_consent,
                    guardian_consent,
                    gps_consent,
                    latitude,
                    longitude,
                    accuracy
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).bind(
                schemeName,
                guardianName.trim(),
                phone.trim(),
                ageGroup,
                gender,
                district.trim(),
                safeAddress,
                safeEducation,
                1,
                1,
                1,
                latitude,
                longitude,
                accuracy
            ).run();

            // ----------------------------------
            // Success response
            // ----------------------------------

            return jsonResponse({

                success: true,

                message: "Registration submitted successfully.",

                registrationId: result.meta.last_row_id

            }, 200, allowedOrigin);

        } catch (error) {

            // Full error is available in Cloudflare Worker logs
            console.error("Registration API error:", error);

            return jsonResponse({

                success: false,

                message: "Server error. Please try again later."

            }, 500, allowedOrigin);
        }
    }
};
