import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_WHATSAPP_MESSAGE_CONFIG,
  WHATSAPP_BUTTON_PAYLOADS,
  WhatsAppApiError,
  WhatsAppConfigError,
  WhatsAppPhoneError,
  createWhatsAppCloudApiClient,
  e164ToWaId,
  loadWhatsAppMessageConfig,
  loadWhatsAppOutboundConfig,
  loadWhatsAppWebhookConfig,
  maskPhoneForLogs,
  normalizeRecipientPhoneForWhatsApp,
  renderWhatsAppMessageTemplate,
  validateSenderDisplayNumber,
  validateWhatsAppId,
  waIdToE164,
  type EnvRecord,
} from "../lib/whatsapp/index.ts";

const MOCK_ACCESS_TOKEN = "mock_meta_sys_user_token_secret_1234567890";
const MOCK_APP_SECRET = "mock_meta_app_secret_abcdef123456";
const MOCK_VERIFY_TOKEN = "mock_webhook_verify_token_xyz987654";

function createValidOutboundEnv(overrides: EnvRecord = {}): EnvRecord {
  return {
    WHATSAPP_ENABLED: "true",
    WHATSAPP_API_VERSION: "v22.0",
    WHATSAPP_PHONE_NUMBER_ID: "123456789012345",
    WHATSAPP_BUSINESS_ACCOUNT_ID: "987654321098765",
    WHATSAPP_SENDER_DISPLAY_NUMBER: "+919876543210",
    WHATSAPP_ACCESS_TOKEN: MOCK_ACCESS_TOKEN,
    WHATSAPP_WELCOME_TEMPLATE_NAME: "maushuu_welcome_callback_preference",
    WHATSAPP_WELCOME_TEMPLATE_LANG: "en",
    WHATSAPP_CONSENT_POLICY_VERSION: "whatsapp_contact_v1",
    WHATSAPP_API_TIMEOUT_MS: "5000",
    ...overrides,
  };
}

describe("Phase 4B WhatsApp Configuration & Split Validation", () => {
  it("loads disabled outbound and webhook config cleanly without Meta credentials", () => {
    const outboundDefault = loadWhatsAppOutboundConfig({});
    assert.equal(outboundDefault.enabled, false);
    assert.equal(outboundDefault.apiVersion, null);
    assert.equal(outboundDefault.accessToken, null);

    const outboundExplicitFalse = loadWhatsAppOutboundConfig({
      WHATSAPP_ENABLED: "false",
    });
    assert.equal(outboundExplicitFalse.enabled, false);

    const webhookDisabled = loadWhatsAppWebhookConfig({
      WHATSAPP_ENABLED: "false",
    });
    assert.equal(webhookDisabled.enabled, false);
    assert.equal(webhookDisabled.appSecret, null);
    assert.equal(webhookDisabled.webhookVerifyToken, null);
  });

  it("validates outbound config WITHOUT requiring webhook secrets and WITHOUT defaulting WHATSAPP_API_VERSION", () => {
    // Succeeds without WHATSAPP_APP_SECRET or WHATSAPP_WEBHOOK_VERIFY_TOKEN
    const config = loadWhatsAppOutboundConfig(createValidOutboundEnv());
    assert.equal(config.enabled, true);
    if (config.enabled) {
      assert.equal(config.apiVersion, "v22.0");
      assert.equal(config.phoneNumberId, "123456789012345");
      assert.equal(config.senderDisplayNumber, "+919876543210");
      assert.equal(config.timeoutMs, 5000);
    }

    // Missing WHATSAPP_API_VERSION must fail (no hardcoded default like v21.0)
    assert.throws(
      () =>
        loadWhatsAppOutboundConfig(
          createValidOutboundEnv({ WHATSAPP_API_VERSION: undefined })
        ),
      (err: unknown) => {
        assert.ok(err instanceof WhatsAppConfigError);
        assert.equal(err.code, "INVALID_WHATSAPP_CONFIG");
        assert.ok(
          err.missingOrInvalidFields.some((f) =>
            f.startsWith("WHATSAPP_API_VERSION")
          )
        );
        assert.ok(!err.message.includes(MOCK_ACCESS_TOKEN));
        return true;
      }
    );

    // Preserves arbitrary valid explicit Meta API version verbatim
    const customVersion = loadWhatsAppOutboundConfig(
      createValidOutboundEnv({ WHATSAPP_API_VERSION: "v23.0" })
    );
    assert.equal(customVersion.enabled, true);
    if (customVersion.enabled) {
      assert.equal(customVersion.apiVersion, "v23.0");
    }
  });

  it("rejects malformed outbound fields without leaking secrets in error messages or JSON", () => {
    assert.throws(
      () =>
        loadWhatsAppOutboundConfig(
          createValidOutboundEnv({
            WHATSAPP_API_VERSION: "22.0",
            WHATSAPP_PHONE_NUMBER_ID: "not-numeric",
            WHATSAPP_ACCESS_TOKEN: "short",
            WHATSAPP_WELCOME_TEMPLATE_NAME: "Invalid-Template-Name",
            WHATSAPP_API_TIMEOUT_MS: "999999",
          })
        ),
      (err: unknown) => {
        assert.ok(err instanceof WhatsAppConfigError);
        assert.equal(err.code, "INVALID_WHATSAPP_CONFIG");
        assert.ok(err.missingOrInvalidFields.length >= 5);
        const serialized = JSON.stringify(err);
        assert.ok(!serialized.includes("short"));
        return true;
      }
    );
  });

  it("validates webhook config separately and requires WHATSAPP_APP_SECRET and WHATSAPP_WEBHOOK_VERIFY_TOKEN when enabled", () => {
    assert.throws(
      () =>
        loadWhatsAppWebhookConfig(
          createValidOutboundEnv({
            WHATSAPP_APP_SECRET: undefined,
            WHATSAPP_WEBHOOK_VERIFY_TOKEN: undefined,
          })
        ),
      (err: unknown) => {
        assert.ok(err instanceof WhatsAppConfigError);
        assert.equal(err.code, "INVALID_WHATSAPP_CONFIG");
        assert.ok(
          err.missingOrInvalidFields.some((f) =>
            f.startsWith("WHATSAPP_APP_SECRET")
          )
        );
        assert.ok(
          err.missingOrInvalidFields.some((f) =>
            f.startsWith("WHATSAPP_WEBHOOK_VERIFY_TOKEN")
          )
        );
        return true;
      }
    );

    const webhookConfig = loadWhatsAppWebhookConfig({
      WHATSAPP_ENABLED: "true",
      WHATSAPP_PHONE_NUMBER_ID: "123456789012345",
      WHATSAPP_APP_SECRET: MOCK_APP_SECRET,
      WHATSAPP_WEBHOOK_VERIFY_TOKEN: MOCK_VERIFY_TOKEN,
    });
    assert.equal(webhookConfig.enabled, true);
    if (webhookConfig.enabled) {
      assert.equal(webhookConfig.appSecret, MOCK_APP_SECRET);
      assert.equal(webhookConfig.webhookVerifyToken, MOCK_VERIFY_TOKEN);
    }
  });
});

describe("Phase 4B Configurable Message Content", () => {
  it("exposes approved button labels, machine payloads, and default STOP acknowledgement", () => {
    const msgConfig = loadWhatsAppMessageConfig({});
    assert.equal(msgConfig.yesButtonLabel, "Yes, set a time");
    assert.equal(msgConfig.noButtonLabel, "No, anytime is fine");
    assert.ok(msgConfig.yesButtonLabel.length <= 20);
    assert.ok(msgConfig.noButtonLabel.length <= 20);
    assert.equal(
      WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_YES,
      "MAUSHUU_PREF_TIME_YES"
    );
    assert.equal(
      WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_NO,
      "MAUSHUU_PREF_TIME_NO"
    );
    assert.equal(
      msgConfig.optOutAck,
      "You have been unsubscribed from Maushuu WhatsApp messages. You will not receive further automated messages."
    );
    assert.equal(msgConfig.optOutAckIsTerminal, true);
    assert.equal(
      msgConfig.thankYouAnytime,
      DEFAULT_WHATSAPP_MESSAGE_CONFIG.thankYouAnytime
    );
  });

  it("supports env overrides, renders placeholders safely, and enforces Meta length/placeholder bounds", () => {
    const custom = loadWhatsAppMessageConfig({
      WHATSAPP_BTN_YES_LABEL: "Pick a slot",
      WHATSAPP_BTN_NO_LABEL: "Call anytime",
      WHATSAPP_MSG_THANK_YOU_WITH_TIME:
        "Thanks {{firstName}}! We noted your callback window.",
      WHATSAPP_MSG_OPT_OUT_ACK:
        "Unsubscribed from Maushuu WhatsApp updates.",
    });

    assert.equal(custom.yesButtonLabel, "Pick a slot");
    assert.equal(custom.noButtonLabel, "Call anytime");
    assert.equal(
      renderWhatsAppMessageTemplate(custom.thankYouWithTime, {
        firstName: "Aarav",
      }),
      "Thanks Aarav! We noted your callback window."
    );
    assert.equal(
      renderWhatsAppMessageTemplate(custom.thankYouWithTime, {
        firstName: null,
      }),
      "Thanks there! We noted your callback window."
    );

    // Rejects >20 char interactive button label
    assert.throws(
      () =>
        loadWhatsAppMessageConfig({
          WHATSAPP_BTN_YES_LABEL: "Yes, I have a preferred time",
        }),
      (err: unknown) => {
        assert.ok(err instanceof WhatsAppConfigError);
        assert.ok(
          err.missingOrInvalidFields.some((f) =>
            f.startsWith("WHATSAPP_BTN_YES_LABEL")
          )
        );
        return true;
      }
    );

    // Rejects unsupported placeholders
    assert.throws(
      () =>
        loadWhatsAppMessageConfig({
          WHATSAPP_MSG_THANK_YOU_ANYTIME: "Hi {{unknownField}}",
        }),
      (err: unknown) => {
        assert.ok(err instanceof WhatsAppConfigError);
        assert.ok(
          err.missingOrInvalidFields.some((f) =>
            f.startsWith("WHATSAPP_MSG_THANK_YOU_ANYTIME")
          )
        );
        return true;
      }
    );
  });
});

describe("Phase 4B Phone Number Helpers", () => {
  it("normalizes Indian and international phones consistently with E.164 <-> waId conversion", () => {
    const localIndian = normalizeRecipientPhoneForWhatsApp("98765-43210");
    assert.equal(localIndian.ok, true);
    if (localIndian.ok) {
      assert.equal(localIndian.data.phoneNormalized, "+919876543210");
      assert.equal(localIndian.data.waId, "919876543210");
    }

    const intl = normalizeRecipientPhoneForWhatsApp("+1 (415) 555-0199");
    assert.equal(intl.ok, true);
    if (intl.ok) {
      assert.equal(intl.data.phoneNormalized, "+14155550199");
      assert.equal(intl.data.waId, "14155550199");
    }

    assert.equal(e164ToWaId("+919876543210"), "919876543210");
    assert.equal(waIdToE164("919876543210"), "+919876543210");
    assert.equal(validateWhatsAppId("+919876543210").ok, false);
    assert.equal(validateWhatsAppId("911234567890").ok, false); // +91 must start with 6-9

    assert.throws(
      () => waIdToE164("00919876543210"),
      (err: unknown) => err instanceof WhatsAppPhoneError
    );

    const displayOk = validateSenderDisplayNumber("+1 555 019 9999");
    assert.equal(displayOk.ok, true);

    assert.equal(maskPhoneForLogs("+919876543210"), "+91******3210");
    assert.equal(maskPhoneForLogs("919876543210"), "91******3210");
  });
});

describe("Phase 4B Meta Cloud API Client (100% Mocked Fetch)", () => {
  it("fails closed when WHATSAPP_ENABLED is false without touching fetch", async () => {
    let fetchCalls = 0;
    const disabledConfig = loadWhatsAppOutboundConfig({
      WHATSAPP_ENABLED: "false",
    });
    const client = createWhatsAppCloudApiClient(disabledConfig, {
      fetchImpl: async () => {
        fetchCalls += 1;
        throw new Error("Should never be called when disabled");
      },
    });

    await assert.rejects(
      () =>
        client.sendTextMessage({
          toWaId: "919876543210",
          body: "Should not send",
        }),
      (err: unknown) =>
        err instanceof WhatsAppConfigError && err.code === "WHATSAPP_DISABLED"
    );
    assert.equal(fetchCalls, 0);
  });

  it("sends template, text, and interactive quick-reply payloads using configured API version and sender ID", async () => {
    const requests: Array<{
      url: string;
      headers: HeadersInit | undefined;
      body: Record<string, unknown>;
    }> = [];

    const config = loadWhatsAppOutboundConfig(createValidOutboundEnv());
    const client = createWhatsAppCloudApiClient(config, {
      fetchImpl: async (input, init) => {
        requests.push({
          url: String(input),
          headers: init?.headers,
          body: JSON.parse(String(init?.body)) as Record<string, unknown>,
        });
        return new Response(
          JSON.stringify({
            messaging_product: "whatsapp",
            contacts: [{ input: "919876543210", wa_id: "919876543210" }],
            messages: [{ id: `wamid.mock.${requests.length}` }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    const templateRes = await client.sendTemplateMessage({
      toWaId: "919876543210",
      bodyParameters: ["Riya"],
      buttonPayloads: [
        { index: 0, payload: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_YES },
        { index: 1, payload: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_NO },
      ],
    });

    assert.equal(templateRes.metaMessageId, "wamid.mock.1");
    assert.equal(templateRes.senderPhoneNumberId, "123456789012345");
    assert.equal(templateRes.apiVersion, "v22.0");
    assert.equal(
      requests[0]!.url,
      "https://graph.facebook.com/v22.0/123456789012345/messages"
    );
    assert.deepEqual(requests[0]!.headers, {
      Authorization: `Bearer ${MOCK_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    });
    assert.deepEqual(requests[0]!.body, {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "919876543210",
      type: "template",
      template: {
        name: "maushuu_welcome_callback_preference",
        language: { code: "en" },
        components: [
          { type: "body", parameters: [{ type: "text", text: "Riya" }] },
          {
            type: "button",
            sub_type: "quick_reply",
            index: "0",
            parameters: [
              { type: "payload", payload: "MAUSHUU_PREF_TIME_YES" },
            ],
          },
          {
            type: "button",
            sub_type: "quick_reply",
            index: "1",
            parameters: [{ type: "payload", payload: "MAUSHUU_PREF_TIME_NO" }],
          },
        ],
      },
    });

    const msgConfig = loadWhatsAppMessageConfig({});
    const interactiveRes = await client.sendInteractiveButtonsMessage({
      toWaId: "919876543210",
      bodyText: msgConfig.timeChoicePrompt,
      buttons: [
        {
          id: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_YES,
          title: msgConfig.yesButtonLabel,
        },
        {
          id: WHATSAPP_BUTTON_PAYLOADS.PREF_TIME_NO,
          title: msgConfig.noButtonLabel,
        },
      ],
    });
    assert.equal(interactiveRes.metaMessageId, "wamid.mock.2");
    assert.equal(requests[1]!.body.type, "interactive");

    const textRes = await client.sendTextMessage({
      toWaId: "919876543210",
      body: msgConfig.optOutAck,
    });
    assert.equal(textRes.metaMessageId, "wamid.mock.3");
    assert.equal(requests[2]!.body.type, "text");

    // Switching sender number via env config changes endpoint URL with zero code edits
    const prodConfig = loadWhatsAppOutboundConfig(
      createValidOutboundEnv({
        WHATSAPP_PHONE_NUMBER_ID: "555666777888999",
        WHATSAPP_API_VERSION: "v23.0",
      })
    );
    const prodClient = createWhatsAppCloudApiClient(prodConfig, {
      fetchImpl: async (input) => {
        requests.push({
          url: String(input),
          headers: undefined,
          body: {},
        });
        return new Response(
          JSON.stringify({ messages: [{ id: "wamid.prod.4" }] }),
          { status: 200 }
        );
      },
    });
    const prodRes = await prodClient.sendTextMessage({
      toWaId: "919876543210",
      body: "Production sender check",
    });
    assert.equal(prodRes.senderPhoneNumberId, "555666777888999");
    assert.equal(
      requests[3]!.url,
      "https://graph.facebook.com/v23.0/555666777888999/messages"
    );
  });

  it("validates recipient waId, template params, and interactive buttons before calling fetch", async () => {
    let fetchCalls = 0;
    const config = loadWhatsAppOutboundConfig(createValidOutboundEnv());
    const client = createWhatsAppCloudApiClient(config, {
      fetchImpl: async () => {
        fetchCalls += 1;
        return new Response("{}", { status: 200 });
      },
    });

    await assert.rejects(
      () =>
        client.sendTextMessage({
          toWaId: "+919876543210", // '+' not allowed in Meta waId
          body: "Hello",
        }),
      (err: unknown) =>
        err instanceof WhatsAppApiError && err.category === "INVALID_INPUT"
    );

    await assert.rejects(
      () =>
        client.sendTemplateMessage({
          toWaId: "919876543210",
          bodyParameters: ["Line1\nLine2"],
        }),
      (err: unknown) =>
        err instanceof WhatsAppApiError && err.category === "INVALID_INPUT"
    );

    await assert.rejects(
      () =>
        client.sendInteractiveButtonsMessage({
          toWaId: "919876543210",
          bodyText: "Choose",
          buttons: [{ id: "id1", title: "Button title longer than 20 chars" }],
        }),
      (err: unknown) =>
        err instanceof WhatsAppApiError && err.category === "INVALID_INPUT"
    );

    assert.equal(fetchCalls, 0);
  });

  it("handles request timeouts without automatic retries and flags deliveryOutcomeUncertain=true", async () => {
    let fetchCalls = 0;
    const config = loadWhatsAppOutboundConfig(
      createValidOutboundEnv({ WHATSAPP_API_TIMEOUT_MS: "1000" })
    );
    // Simulate a fast abort via custom config copy with short timeout test or immediate abort
    const shortTimeoutConfig = { ...config, timeoutMs: 25 };

    const client = createWhatsAppCloudApiClient(shortTimeoutConfig, {
      fetchImpl: (_input, init) => {
        fetchCalls += 1;
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const abortErr = new Error("The operation was aborted");
            abortErr.name = "AbortError";
            reject(abortErr);
          });
        });
      },
    });

    await assert.rejects(
      () =>
        client.sendTextMessage({
          toWaId: "919876543210",
          body: "Timeout test",
        }),
      (err: unknown) => {
        assert.ok(err instanceof WhatsAppApiError);
        assert.equal(err.category, "TIMEOUT");
        assert.equal(err.retryable, false);
        assert.equal(err.deliveryOutcomeUncertain, true);
        return true;
      }
    );
    assert.equal(fetchCalls, 1);
  });

  it("classifies Meta rate limits, temporary failures, auth/template/recipient errors, malformed 2xx, and redacts secrets/phones", async () => {
    const config = loadWhatsAppOutboundConfig(createValidOutboundEnv());

    // 1. Rate limit (HTTP 429 + code 130429 + Retry-After)
    const rateLimitedClient = createWhatsAppCloudApiClient(config, {
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: {
              message: "Throughput limit exceeded",
              type: "OAuthException",
              code: 130429,
              fbtrace_id: "trace_rl_1",
            },
          }),
          { status: 429, headers: { "Retry-After": "45" } }
        ),
    });
    await assert.rejects(
      () =>
        rateLimitedClient.sendTextMessage({
          toWaId: "919876543210",
          body: "Rate limit check",
        }),
      (err: unknown) => {
        assert.ok(err instanceof WhatsAppApiError);
        assert.equal(err.category, "RATE_LIMITED");
        assert.equal(err.retryable, true);
        assert.equal(err.retryAfterSeconds, 45);
        assert.equal(err.metaErrorCode, 130429);
        return true;
      }
    );

    // 2. Temporary service failure (HTTP 503 + code 131016)
    const tempFailClient = createWhatsAppCloudApiClient(config, {
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: { message: "Service unavailable", code: 131016 },
          }),
          { status: 503 }
        ),
    });
    await assert.rejects(
      () =>
        tempFailClient.sendTextMessage({
          toWaId: "919876543210",
          body: "Temp fail check",
        }),
      (err: unknown) =>
        err instanceof WhatsAppApiError &&
        err.category === "TEMPORARY_SERVICE_FAILURE" &&
        err.retryable === true
    );

    // 3. Auth error echoing access token, Authorization header, and full phone number -> must sanitize!
    const authLeakyClient = createWhatsAppCloudApiClient(config, {
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: {
              message: `Invalid token ${MOCK_ACCESS_TOKEN} authorization: Bearer xyz999 for +919876543210`,
              type: "OAuthException",
              code: 190,
            },
          }),
          { status: 401 }
        ),
    });
    await assert.rejects(
      () =>
        authLeakyClient.sendTextMessage({
          toWaId: "919876543210",
          body: "Auth check",
        }),
      (err: unknown) => {
        assert.ok(err instanceof WhatsAppApiError);
        assert.equal(err.category, "AUTHENTICATION_ERROR");
        assert.equal(err.retryable, false);
        const serialized = JSON.stringify(err);
        assert.ok(!serialized.includes(MOCK_ACCESS_TOKEN));
        assert.ok(!serialized.includes("xyz999"));
        assert.ok(!serialized.includes("919876543210"));
        assert.ok(serialized.includes("[REDACTED]"));
        assert.ok(serialized.includes("+91******3210"));
        return true;
      }
    );

    // 4. Recipient allowlist error (code 131030) & Template error (code 132001)
    const allowlistClient = createWhatsAppCloudApiClient(config, {
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: {
              message: "Recipient phone number not in allowed list",
              code: 131030,
            },
          }),
          { status: 400 }
        ),
    });
    await assert.rejects(
      () =>
        allowlistClient.sendTextMessage({
          toWaId: "919876543210",
          body: "Allowlist check",
        }),
      (err: unknown) =>
        err instanceof WhatsAppApiError &&
        err.category === "RECIPIENT_ERROR" &&
        err.retryable === false
    );

    const templateErrClient = createWhatsAppCloudApiClient(config, {
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: { message: "Template name does not exist", code: 132001 },
          }),
          { status: 404 }
        ),
    });
    await assert.rejects(
      () =>
        templateErrClient.sendTemplateMessage({
          toWaId: "919876543210",
        }),
      (err: unknown) =>
        err instanceof WhatsAppApiError &&
        err.category === "TEMPLATE_ERROR" &&
        err.retryable === false
    );

    // 5. Malformed 2xx response missing messages[0].id
    const malformed2xxClient = createWhatsAppCloudApiClient(config, {
      fetchImpl: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    });
    await assert.rejects(
      () =>
        malformed2xxClient.sendTextMessage({
          toWaId: "919876543210",
          body: "Malformed 200 check",
        }),
      (err: unknown) =>
        err instanceof WhatsAppApiError &&
        err.category === "INVALID_API_RESPONSE" &&
        err.deliveryOutcomeUncertain === true
    );
  });
});
