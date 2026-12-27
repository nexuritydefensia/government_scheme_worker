
"use strict";

// ==========================================
// Welfare Information Enquiry Center
// Cloudflare Worker + D1
// Mandatory GPS Registration
// ==========================================


// ==========================================
// ALLOWED VALUES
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


// ==========================================
// JSON RESPONSE HELPER
// ==========================================

function jsonResponse(data, status, origin) {

    return new Response(

        JSON.stringify(data),

        {

            status: status,

            headers: {

                "Content-Type": "application/json",

                "Access-Control-Allow-Origin": origin,

                "Access-Control-Allow-Methods": "POST, OPTIONS",

                "Access-Control-Allow-Headers": "Content-Type",

                "Vary": "Origin",

                "Cache-Control": "no-store"

            }

        }

    );

}


// ==========================================
// MAIN WORKER
// ==========================================

export default {

    async fetch(request, env) {

        const allowedOrigin = env.ALLOWED_ORIGIN;

        const requestOrigin = request.headers.get("Origin");


        // ==================================
        // ORIGIN VALIDATION
        // ==================================

        if (

            !allowedOrigin ||

            requestOrigin !== allowedOrigin

        ) {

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


        // ==================================
        // CORS PREFLIGHT
        // ==================================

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


        // ==================================
        // URL VALIDATION
        // ==================================

        const url = new URL(request.url);


        if (url.pathname !== "/api/register") {

            return jsonResponse({

                success: false,

                message: "API endpoint not found."

            }, 404, allowedOrigin);

        }


        // ==================================
        // METHOD VALIDATION
        // ==================================

        if (request.method !== "POST") {

            return jsonResponse({

                success: false,

                message: "Method not allowed."

            }, 405, allowedOrigin);

        }


        try {

            // ==================================
            // DATABASE VALIDATION
            // ==================================

            if (!env.DB) {

                throw new Error(
                    "D1 database binding DB is missing."
                );

            }


            // ==================================
            // REQUEST BODY
            // ==================================

            const data = await request.json();


            if (

                !data ||

                typeof data !== "object" ||

                Array.isArray(data)

            ) {

                return jsonResponse({

                    success: false,

                    message: "Invalid registration data."

                }, 400, allowedOrigin);

            }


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


            // ==================================
            // SCHEME VALIDATION
            // ==================================

            if (!ALLOWED_SCHEMES.includes(schemeName)) {

                return jsonResponse({

                    success: false,

                    message: "Please select a valid welfare scheme."

                }, 400, allowedOrigin);

            }


            // ==================================
            // GUARDIAN NAME VALIDATION
            // ==================================

            if (

                typeof guardianName !== "string" ||

                guardianName.trim().length < 2 ||

                guardianName.trim().length > 80

            ) {

                return jsonResponse({

                    success: false,

                    message: "Please enter a valid applicant or guardian name."

                }, 400, allowedOrigin);

            }


            // ==================================
            // PHONE VALIDATION
            // ==================================

            if (

                typeof phone !== "string" ||

                !/^[6-9][0-9]{9}$/.test(phone.trim())

            ) {

                return jsonResponse({

                    success: false,

                    message: "Please enter a valid 10-digit mobile number."

                }, 400, allowedOrigin);

            }


            // ==================================
            // AGE GROUP VALIDATION
            // ==================================

            if (!ALLOWED_AGE_GROUPS.includes(ageGroup)) {

                return jsonResponse({

                    success: false,

                    message: "Please select a valid age group."

                }, 400, allowedOrigin);

            }


            // ==================================
            // GENDER VALIDATION
            // ==================================

            if (!ALLOWED_GENDERS.includes(gender)) {

                return jsonResponse({

                    success: false,

                    message: "Please select a valid gender."

                }, 400, allowedOrigin);

            }


            // ==================================
            // DISTRICT VALIDATION
            // ==================================

            if (

                typeof district !== "string" ||

                district.trim().length < 2 ||

                district.trim().length > 50

            ) {

                return jsonResponse({

                    success: false,

                    message: "Please select a valid district."

                }, 400, allowedOrigin);

            }


            // ==================================
            // OPTIONAL TEXT VALIDATION
            // ==================================

            const safeAddress =

                typeof address === "string"

                    ? address.trim()

                    : "";


            const safeEducation =

                typeof education === "string"

                    ? education.trim()

                    : "";


            if (

                safeAddress.length > 500 ||

                safeEducation.length > 60

            ) {

                return jsonResponse({

                    success: false,

                    message: "One or more fields are too long."

                }, 400, allowedOrigin);

            }


            // ==================================
            // DATA CONSENT
            // ==================================

            if (dataConsent !== true) {

                return jsonResponse({

                    success: false,

                    message: "Data consent is required."

                }, 400, allowedOrigin);

            }


            // ==================================
            // GUARDIAN CONSENT
            // ==================================

            if (guardianConsent !== true) {

                return jsonResponse({

                    success: false,

                    message: "Applicant or guardian consent is required."

                }, 400, allowedOrigin);

            }


            // ==================================
            // GPS CONSENT
            // ==================================

            if (gpsConsent !== true) {

                return jsonResponse({

                    success: false,

                    message: "GPS consent is required."

                }, 400, allowedOrigin);

            }


            // ==================================
            // MANDATORY GPS VALIDATION
            // ==================================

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

                    message:
                        "Valid location coordinates are required. Please enable device location and try again."

                }, 400, allowedOrigin);

            }


            const latitude = location.latitude;

            const longitude = location.longitude;

            const accuracy = location.accuracy;


            // ==================================
            // INSERT INTO D1 DATABASE
            // ==================================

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


            // ==================================
            // SUCCESS RESPONSE
            // ==================================

            return jsonResponse({

                success: true,

                message: "Registration submitted successfully.",

                registrationId: result.meta.last_row_id

            }, 200, allowedOrigin);


        } catch (error) {

            // ==================================
            // ERROR LOGGING
            // ==================================

            console.error(
                "Registration API error:",
                error
            );


            return jsonResponse({

                success: false,

                message:
                    "Server error. Please try again later."

            }, 500, allowedOrigin);

        }

    }

};
