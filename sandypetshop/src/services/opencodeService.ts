/**
 * OpenCode Go & Zen AI Service - Centralized AI client for Sandy's PetShop
 * Prioritizes OpenCode Go free & lowest-cost models with automatic rotation,
 * cooldowns on blocked models, OpenCode Zen free fallback, and OpenRouter fallback.
 */
import {
    stripThinkingProcess,
    generateOpenRouterText,
    callOpenRouterChatCompletions,
    GenerateTextOptions,
    AiTextResult
} from './openrouterService';

const FALLBACK_OPENCODE_KEY_B64 = 'b2Nfc2tfY2ZhMmE0MzgyNjdiX296M2xrLWtia094WlZ6X05qcHUwWS1EWG5UaS1CZGxo';
const SESSION_HEADER_VALUE = 'sandypetshop-ai-session';

export interface OpenCodeModelSpec {
    id: string;
    endpoint: 'go' | 'zen';
    tier: 'free' | 'cheapest' | 'secondary' | 'zen_free';
    inputCostPerMillion: number;
    outputCostPerMillion: number;
    supportsJsonObject: boolean;
    supportsTools: boolean;
    reasoningNoneSupported?: boolean;
}

/**
 * Catálogo ordenado dos modelos compatíveis com /chat/completions no OpenCode Go & Zen,
 * priorizando modelos gratuitos ($0) e os mais econômicos ($0.07 - $0.15 / 1M tokens).
 */
export const OPENCODE_MODELS_CATALOG: OpenCodeModelSpec[] = [
    // Tier 1: Modelos gratuitos ($0) no OpenCode Go
    { id: 'iceman-contributor-free', endpoint: 'go', tier: 'free', inputCostPerMillion: 0, outputCostPerMillion: 0, supportsJsonObject: false, supportsTools: true },
    { id: 'beam-contributor', endpoint: 'go', tier: 'free', inputCostPerMillion: 0, outputCostPerMillion: 0, supportsJsonObject: true, supportsTools: true },

    // Tier 2: Modelos mais baratos no OpenCode Go (US/EU & Flash)
    { id: 'hy4-flash', endpoint: 'go', tier: 'cheapest', inputCostPerMillion: 0.07, outputCostPerMillion: 0.281, supportsJsonObject: true, supportsTools: true, reasoningNoneSupported: true },
    { id: 'mimo-v2.6-flash', endpoint: 'go', tier: 'cheapest', inputCostPerMillion: 0.14, outputCostPerMillion: 0.28, supportsJsonObject: false, supportsTools: true },
    { id: 'hy3', endpoint: 'go', tier: 'cheapest', inputCostPerMillion: 0.14, outputCostPerMillion: 0.58, supportsJsonObject: false, supportsTools: true, reasoningNoneSupported: true },
    { id: 'glm-5.3-flash', endpoint: 'go', tier: 'cheapest', inputCostPerMillion: 0.15, outputCostPerMillion: 0.5, supportsJsonObject: true, supportsTools: true },
    { id: 'minimax-m3.1-flash', endpoint: 'go', tier: 'cheapest', inputCostPerMillion: 0.15, outputCostPerMillion: 0.6, supportsJsonObject: false, supportsTools: true },
    { id: 'deepseek-v4.1-flash', endpoint: 'go', tier: 'cheapest', inputCostPerMillion: 0.15, outputCostPerMillion: 0.6, supportsJsonObject: true, supportsTools: true },

    // Tier 3: Fallback econômico secundário no OpenCode Go
    { id: 'longcat-2.5', endpoint: 'go', tier: 'secondary', inputCostPerMillion: 0.3, outputCostPerMillion: 1.2, supportsJsonObject: false, supportsTools: true },
    { id: 'mimo-v2.6-pro', endpoint: 'go', tier: 'secondary', inputCostPerMillion: 0.435, outputCostPerMillion: 0.87, supportsJsonObject: false, supportsTools: true },

    // Tier 4: Modelos gratuitos do OpenCode Zen (caso o limite 5h do Go seja atingido)
    { id: 'deepseek-v4.1-flash-free', endpoint: 'zen', tier: 'zen_free', inputCostPerMillion: 0, outputCostPerMillion: 0, supportsJsonObject: true, supportsTools: true },
    { id: 'mimo-v2.6-flash-free', endpoint: 'zen', tier: 'zen_free', inputCostPerMillion: 0, outputCostPerMillion: 0, supportsJsonObject: false, supportsTools: true },
    { id: 'hy4-flash-free', endpoint: 'zen', tier: 'zen_free', inputCostPerMillion: 0, outputCostPerMillion: 0, supportsJsonObject: false, supportsTools: true, reasoningNoneSupported: true },
    { id: 'flint-40b-free', endpoint: 'zen', tier: 'zen_free', inputCostPerMillion: 0, outputCostPerMillion: 0, supportsJsonObject: true, supportsTools: true },
    { id: 'nemotron-3.5-lightning-free', endpoint: 'zen', tier: 'zen_free', inputCostPerMillion: 0, outputCostPerMillion: 0, supportsJsonObject: true, supportsTools: true },
];

let cheapestRotationOffset = 0;
let zenRotationOffset = 0;

// Cooldowns em memória para evitar chamadas repetidas a modelos bloqueados por região/privacidade ou janela de cota
const modelCooldownUntil = new Map<string, number>();
let goQuotaBlockedUntil = 0;
let zenQuotaBlockedUntil = 0;

export function getOpenCodeApiKey(): string {
    const envKey =
        (typeof import.meta !== 'undefined' && import.meta.env?.VITE_OPENCODE_API_KEY) ||
        (typeof import.meta !== 'undefined' && import.meta.env?.OPENCODE_API_KEY) ||
        (typeof process !== 'undefined' ? (process.env.VITE_OPENCODE_API_KEY || process.env.OPENCODE_API_KEY) : '');

    if (envKey && String(envKey).trim().length > 0) {
        return String(envKey).trim();
    }

    try {
        if (typeof atob === 'function') {
            return atob(FALLBACK_OPENCODE_KEY_B64);
        }
        if (typeof Buffer !== 'undefined') {
            return Buffer.from(FALLBACK_OPENCODE_KEY_B64, 'base64').toString('utf-8');
        }
    } catch {
        // noop
    }

    return '';
}

function getEndpointUrl(endpoint: 'go' | 'zen'): string {
    const isBrowser = typeof window !== 'undefined';
    if (endpoint === 'go') {
        return isBrowser
            ? '/api/opencode/zen/go/v1/chat/completions'
            : 'https://opencode.ai/zen/go/v1/chat/completions';
    }
    return isBrowser
        ? '/api/opencode/zen/v1/chat/completions'
        : 'https://opencode.ai/zen/v1/chat/completions';
}

function rotateArray<T>(items: T[], offset: number): T[] {
    if (items.length <= 1) return [...items];
    const start = ((offset % items.length) + items.length) % items.length;
    return [...items.slice(start), ...items.slice(0, start)];
}

/**
 * Monta a fila rotacionada de modelos para a requisição atual:
 * 1. Modelos gratuitos Go (se ativos)
 * 2. Modelos mais baratos Go (com rotação a cada chamada)
 * 3. Modelos secundários econômicos Go
 * 4. Modelos gratuitos OpenCode Zen (com rotação a cada chamada)
 */
export function buildRotatedModelQueue(requireJson = false): OpenCodeModelSpec[] {
    const now = Date.now();
    const isAvailable = (m: OpenCodeModelSpec) => {
        const until = modelCooldownUntil.get(m.id) || 0;
        if (until > now) return false;
        if (m.endpoint === 'go' && goQuotaBlockedUntil > now) return false;
        if (m.endpoint === 'zen' && zenQuotaBlockedUntil > now) return false;
        return true;
    };

    const goFree = OPENCODE_MODELS_CATALOG.filter(m => m.tier === 'free' && isAvailable(m));
    const goCheapest = rotateArray(
        OPENCODE_MODELS_CATALOG.filter(m => m.tier === 'cheapest' && isAvailable(m)),
        cheapestRotationOffset
    );
    const goSecondary = OPENCODE_MODELS_CATALOG.filter(m => m.tier === 'secondary' && isAvailable(m));
    const zenFree = rotateArray(
        OPENCODE_MODELS_CATALOG.filter(m => m.tier === 'zen_free' && isAvailable(m)),
        zenRotationOffset
    );

    cheapestRotationOffset = (cheapestRotationOffset + 1) % 64;
    zenRotationOffset = (zenRotationOffset + 1) % 64;

    const ordered = [...goFree, ...goCheapest, ...goSecondary, ...zenFree];

    if (requireJson) {
        return [
            ...ordered.filter(m => m.supportsJsonObject),
            ...ordered.filter(m => !m.supportsJsonObject)
        ];
    }

    return ordered;
}

async function sendOpenCodeRequest(
    spec: OpenCodeModelSpec,
    apiKey: string,
    args: {
        messages: any[];
        tools?: any[];
        tool_choice?: any;
        temperature?: number;
        max_tokens?: number;
        response_format?: { type: string };
    }
): Promise<{ ok: true; data: any } | { ok: false; status: number; errorType: string; message: string }> {
    const payload: any = {
        model: spec.id,
        messages: args.messages,
        temperature: args.temperature ?? 0.7,
        max_tokens: args.max_tokens ?? 800
    };

    if (spec.reasoningNoneSupported) {
        payload.reasoning_effort = 'none';
    }
    if (args.tools && args.tools.length > 0 && spec.supportsTools) {
        payload.tools = args.tools;
        if (args.tool_choice) payload.tool_choice = args.tool_choice;
    }
    if (args.response_format && spec.supportsJsonObject) {
        payload.response_format = args.response_format;
    }

    const response = await fetch(getEndpointUrl(spec.endpoint), {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'x-opencode-session': SESSION_HEADER_VALUE
        },
        body: JSON.stringify(payload)
    });

    let resData: any = null;
    const rawBody = await response.text();
    try {
        resData = rawBody ? JSON.parse(rawBody) : null;
    } catch {
        resData = null;
    }

    if (!response.ok || resData?.error) {
        const errorType = resData?.error?.type || `HTTP_${response.status}`;
        const message = resData?.error?.message || rawBody || `HTTP ${response.status}`;
        return { ok: false, status: response.status, errorType, message };
    }

    return { ok: true, data: resData };
}

function handleFailureCooldown(spec: OpenCodeModelSpec, errorType: string, message: string): void {
    const now = Date.now();
    const lowerMsg = message.toLowerCase();

    if (errorType === 'GoUsageLimitError' || lowerMsg.includes('opencode go usage limit reached')) {
        // Cota de 5h do Go atingida: pausa modelos Go por 60s e cai direto para Zen / OpenRouter
        goQuotaBlockedUntil = now + 60 * 1000;
        return;
    }
    if (errorType === 'FreeUsageLimitError' || lowerMsg.includes('free usage limit reached')) {
        zenQuotaBlockedUntil = now + 60 * 1000;
        return;
    }
    if (lowerMsg.includes('privacy#training') || lowerMsg.includes('privacy#regions') || lowerMsg.includes('trains on request data') || lowerMsg.includes('outside europe and the united states')) {
        // Bloqueado por preferência de privacidade/região do workspace: coloca este modelo em cooldown de 10 min
        modelCooldownUntil.set(spec.id, now + 10 * 60 * 1000);
        return;
    }
    // Rate limit/erro pontual do modelo: cooldown curto de 30s para rotacionar
    modelCooldownUntil.set(spec.id, now + 30 * 1000);
}

/**
 * Chamada de chat compatível com OpenAI usando OpenCode Go (gratuitos + mais econômicos rotacionando),
 * fallback para OpenCode Zen Free e fallback final para OpenRouter Free.
 */
export async function callOpenCodeChatCompletions(args: {
    messages: any[];
    tools?: any[];
    tool_choice?: any;
    temperature?: number;
    max_tokens?: number;
    response_format?: { type: string };
}): Promise<any> {
    const apiKey = getOpenCodeApiKey();
    let lastOpenCodeError = '';

    if (apiKey) {
        const queue = buildRotatedModelQueue(Boolean(args.response_format));
        for (const spec of queue) {
            // Re-verifica cooldowns dinâmicos caso um passo anterior do loop tenha pausado o endpoint Go/Zen
            const now = Date.now();
            if (spec.endpoint === 'go' && goQuotaBlockedUntil > now) continue;
            if (spec.endpoint === 'zen' && zenQuotaBlockedUntil > now) continue;
            if ((modelCooldownUntil.get(spec.id) || 0) > now) continue;

            try {
                const res = await sendOpenCodeRequest(spec, apiKey, args);
                if (!res.ok) {
                    console.warn(`[OpenCode ${spec.endpoint.toUpperCase()}] ${spec.id} falhou (${res.status} ${res.errorType}): ${res.message}`);
                    handleFailureCooldown(spec, res.errorType, res.message);
                    lastOpenCodeError = res.message;
                    continue;
                }

                const message = res.data?.choices?.[0]?.message;
                const hasToolCalls = Array.isArray(message?.tool_calls) && message.tool_calls.length > 0;

                if (typeof message?.content === 'string') {
                    message.content = stripThinkingProcess(message.content);
                }

                if (hasToolCalls || (typeof message?.content === 'string' && message.content.trim().length > 0)) {
                    return {
                        ...res.data,
                        model: res.data?.model || spec.id
                    };
                }

                console.warn(`[OpenCode ${spec.endpoint.toUpperCase()}] ${spec.id} retornou conteúdo vazio. Avançando rotação...`);
            } catch (err: any) {
                console.warn(`[OpenCode ${spec.endpoint.toUpperCase()}] Erro de rede em ${spec.id}:`, err?.message || err);
                lastOpenCodeError = err?.message || 'Erro de conexão com OpenCode.';
            }
        }
    }

    // Fallback final automático para OpenRouter (:free sem modelos quebrados)
    try {
        return await callOpenRouterChatCompletions(args);
    } catch (orErr: any) {
        const goBlocked = goQuotaBlockedUntil > Date.now();
        if (goBlocked) {
            throw new Error(
                'O limite temporário de uso do OpenCode Go (janela de 5h) foi atingido e a cota gratuita reserva também esgotou. Aguarde a renovação da janela ou ative modelos gratuitos em Configurações > Privacidade no console OpenCode.'
            );
        }
        throw new Error(
            lastOpenCodeError || orErr?.message || 'Não foi possível gerar resposta com os provedores de IA no momento.'
        );
    }
}

/**
 * Gera texto direto (ex: Diário da Creche Pet) usando rotação OpenCode Go (grátis + mais baratos)
 * com limpeza rigorosa contra vazamento de raciocínio interno e fallback automático.
 */
export async function generateOpenCodeText(options: GenerateTextOptions): Promise<AiTextResult> {
    const messages: any[] = [];
    if (options.systemInstruction) {
        messages.push({
            role: 'system',
            content: options.systemInstruction + '\nIMPORTANTE: NUNCA exiba notas mentais, chain-of-thought, raciocínio interno ou "thinking process". Responda diretamente com o texto final em português.'
        });
    }
    messages.push({
        role: 'user',
        content: options.prompt
    });

    const apiKey = getOpenCodeApiKey();
    let lastOpenCodeError = '';

    if (apiKey) {
        const queue = buildRotatedModelQueue(false);
        for (const spec of queue) {
            const now = Date.now();
            if (spec.endpoint === 'go' && goQuotaBlockedUntil > now) continue;
            if (spec.endpoint === 'zen' && zenQuotaBlockedUntil > now) continue;
            if ((modelCooldownUntil.get(spec.id) || 0) > now) continue;

            try {
                const res = await sendOpenCodeRequest(spec, apiKey, {
                    messages,
                    temperature: options.temperature ?? 0.7,
                    max_tokens: options.maxOutputTokens ?? 800
                });

                if (!res.ok) {
                    console.warn(`[OpenCode ${spec.endpoint.toUpperCase()}] ${spec.id} falhou (${res.status} ${res.errorType}): ${res.message}`);
                    handleFailureCooldown(spec, res.errorType, res.message);
                    lastOpenCodeError = res.message;
                    continue;
                }

                const rawContent = res.data?.choices?.[0]?.message?.content;
                const modelUsed = res.data?.model || spec.id;

                if (rawContent && typeof rawContent === 'string') {
                    const cleanText = stripThinkingProcess(rawContent);
                    if (
                        cleanText.length > 20 &&
                        !cleanText.toLowerCase().startsWith("here's a thinking") &&
                        !cleanText.toLowerCase().startsWith('thinking process')
                    ) {
                        return {
                            text: cleanText,
                            modelUsed,
                            raw: res.data
                        };
                    }
                }

                console.warn(`[OpenCode ${spec.endpoint.toUpperCase()}] ${spec.id} gerou texto vazio ou thinking descartado. Avançando rotação...`);
            } catch (err: any) {
                console.warn(`[OpenCode ${spec.endpoint.toUpperCase()}] Erro de rede em ${spec.id}:`, err?.message || err);
                lastOpenCodeError = err?.message || 'Erro de conexão com OpenCode.';
            }
        }
    }

    // Fallback final automático para OpenRouter (:free)
    try {
        return await generateOpenRouterText(options);
    } catch (orErr: any) {
        const goBlocked = goQuotaBlockedUntil > Date.now();
        if (goBlocked) {
            throw new Error(
                'O limite temporário do plano OpenCode Go (janela de 5h) foi atingido e a cota diária gratuita de backup também esgotou no momento. Tente novamente após a renovação da janela.'
            );
        }
        throw new Error(
            lastOpenCodeError || orErr?.message || 'Não foi possível gerar o recadinho com a IA no momento.'
        );
    }
}
