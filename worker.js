// =====================================
// JSON RESPONSE
// =====================================

function jsonResponse(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
      "Cache-Control": "no-store"
    }
  });
}

// =====================================
// CLOUDFLARE WORKER
// =====================================

export default {

  async fetch(request, env) {

    const allowedOrigin = env.ALLOWED_ORIGIN;
    const origin = request.headers.get("Origin");

    if (!allowedOrigin || origin !== allowedOrigin) {
      return new Response("Forbidden", { status: 403 });
    }

    // =================================
    // CORS PREFLIGHT
    // =================================

    if (request.method === "OPTIONS") {

      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": allowedOrigin,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Vary": "Origin"
        }
      });
    }

    // =================================
    // ENDPOINT VALIDATION
    // =================================

    const pathname = new URL(request.url).pathname;

    if (
      request.method !== "POST" ||
      pathname !== "/api/register"
    ) {
      return jsonResponse(
        { error: "Invalid API endpoint" },
        404,
        allowedOrigin
      );
    }

    // =================================
    // REQUEST PROCESSING
    // =================================

    try {

      const data = await request.json();

      const {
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

      // =================================
      // BASIC FIELD VALIDATION
      // =================================

      const allowedAgeGroups = [
        "Baby (0-2 years)",
        "Child (3-12 years)",
        "Teenager (13-17 years)",
        "Adult (18-59 years)",
        "Senior Citizen (60+ years)"
      ];

      const allowedGenders = [
        "Male",
        "Female",
        "Other",
        "Prefer not to say"
      ];

      if (
        typeof guardianName !== "string" ||
        guardianName.trim().length < 2 ||
        guardianName.trim().length > 80 ||

        typeof phone !== "string" ||
        !/^[6-9][0-9]{9}$/.test(phone) ||

        !allowedAgeGroups.includes(ageGroup) ||

        !allowedGenders.includes(gender) ||

        typeof district !== "string" ||
        district.trim().length < 2 ||
        district.length > 50 ||

        typeof address !== "string" ||
        address.trim().length < 5 ||
        address.length > 500 ||

        typeof education !== "string" ||
        education.length < 2 ||
        education.length > 60 ||

        dataConsent !== true ||
        guardianConsent !== true
      ) {

        return jsonResponse(
          {
            error: "தயவுசெய்து சரியான விவரங்களை உள்ளிடவும்."
          },
          400,
          allowedOrigin
        );
      }

      // =================================
      // GPS VALIDATION
      // GPS IS OPTIONAL
      // =================================

      let latitude = null;
      let longitude = null;
      let accuracy = null;
      let savedGpsConsent = 0;

      if (gpsConsent === true) {

        if (!location) {

          return jsonResponse(
            {
              error: "GPS இருப்பிட விவரங்கள் கிடைக்கவில்லை."
            },
            400,
            allowedOrigin
          );
        }

        if (
          typeof location.latitude !== "number" ||
          typeof location.longitude !== "number" ||
          typeof location.accuracy !== "number" ||

          !Number.isFinite(location.latitude) ||
          !Number.isFinite(location.longitude) ||
          !Number.isFinite(location.accuracy) ||

          location.latitude < -90 ||
          location.latitude > 90 ||

          location.longitude < -180 ||
          location.longitude > 180 ||

          location.accuracy < 0 ||
          location.accuracy > 100000
        ) {

          return jsonResponse(
            {
              error: "சரியான GPS இருப்பிட விவரங்களை வழங்கவும்."
            },
            400,
            allowedOrigin
          );
        }

        latitude = location.latitude;
        longitude = location.longitude;
        accuracy = location.accuracy;
        savedGpsConsent = 1;
      }

      // =================================
      // DATABASE INSERT
      // =================================

      const result = await env.DB.prepare(`
        INSERT INTO registrations (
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
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(

        guardianName.trim(),
        phone,
        ageGroup,
        gender,
        district.trim(),
        address.trim(),
        education,

        1,
        1,
        savedGpsConsent,

        latitude,
        longitude,
        accuracy

      ).run();

      // =================================
      // SUCCESS RESPONSE
      // =================================

      return jsonResponse(
        {
          success: true,
          registrationId: result.meta.last_row_id,
          message: "விசாரணை வெற்றிகரமாகப் பதிவு செய்யப்பட்டது."
        },
        201,
        allowedOrigin
      );

    } catch (error) {

      console.error("Registration API error:", error);

      return jsonResponse(
        {
          error: "சர்வர் பிழை. பின்னர் முயற்சிக்கவும்."
        },
        500,
        allowedOrigin
      );
    }

  }
};
