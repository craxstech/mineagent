import type { ProviderDefinition, ProviderId } from '@/types';

export const PROVIDERS: ProviderDefinition[] = [
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    short: 'NIM',
    description: 'Inference microservices & hosted catalog',
    defaultBaseUrl: 'https://integrate.api.nvidia.com/v1',
    docsUrl: 'https://build.nvidia.com',
    requiresKey: true,
    badge: 'FASTEST',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    short: 'OpenAI',
    description: 'GPT models & reasoning endpoints',
    defaultBaseUrl: 'https://api.openai.com/v1',
    docsUrl: 'https://platform.openai.com',
    requiresKey: true,
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    short: 'Router',
    description: 'One key, hundreds of models',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    docsUrl: 'https://openrouter.ai',
    requiresKey: true,
  },
  {
    id: 'groq',
    name: 'Groq',
    short: 'Groq',
    description: 'LPU inference, extremely low latency',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    docsUrl: 'https://console.groq.com',
    requiresKey: true,
  },
  {
    id: 'together',
    name: 'Together AI',
    short: 'Together',
    description: 'Open models on managed clusters',
    defaultBaseUrl: 'https://api.together.xyz/v1',
    docsUrl: 'https://together.ai',
    requiresKey: true,
  },
  {
    id: 'fireworks',
    name: 'Fireworks',
    short: 'Fireworks',
    description: 'Fast serverless model inference',
    defaultBaseUrl: 'https://api.fireworks.ai/inference/v1',
    docsUrl: 'https://fireworks.ai',
    requiresKey: true,
  },
  {
    id: 'ollama',
    name: 'Ollama',
    short: 'Local',
    description: 'Local runtime on your own hardware',
    defaultBaseUrl: 'http://localhost:11434/v1',
    docsUrl: 'https://ollama.com',
    requiresKey: false,
  },
  {
    id: 'custom',
    name: 'Custom endpoint',
    short: 'Custom',
    description: 'Any OpenAI-compatible base URL',
    defaultBaseUrl: 'https://example.com/v1',
    docsUrl: '',
    requiresKey: true,
  },
];

export const PROVIDER_BY_ID: Record<ProviderId, ProviderDefinition> = PROVIDERS.reduce(
  (acc, provider) => {
    acc[provider.id] = provider;
    return acc;
  },
  {} as Record<ProviderId, ProviderDefinition>,
);

export interface SeedModel {
  id: string;
  name: string;
  contextLength: number;
  inputPrice?: number;
  outputPrice?: number;
  tags: string[];
  description?: string;
}

/**
 * Seed catalogs are only used when a provider's GET /models endpoint is unavailable
 * (for example Ollama running offline). The registry always prefers live /models.
 */
export const SEED_MODELS: Record<ProviderId, SeedModel[]> = {
  nvidia: [
    {
      id: 'deepseek-ai/deepseek-r1',
      name: 'DeepSeek-R1',
      contextLength: 128000,
      inputPrice: 0.55,
      outputPrice: 0.55,
      tags: ['Code Specialized', 'Reasoning Engine', '128k Context', 'Tool Calling'],
      description: '671B MoE · 37B active',
    },
    {
      id: 'qwen/qwen2.5-coder-32b-instruct',
      name: 'Qwen 2.5 Coder 32B',
      contextLength: 32768,
      inputPrice: 0.15,
      outputPrice: 0.15,
      tags: ['Ultra Latency', '32k Context', 'Python / TS'],
      description: '32B Dense · 180 tok/s',
    },
    {
      id: 'meta/llama-3.3-70b-instruct',
      name: 'Llama 3.3 70B Instruct',
      contextLength: 128000,
      inputPrice: 0.35,
      outputPrice: 0.35,
      tags: ['Architecture & RFC', 'JSON Mode'],
      description: '70B Dense · 128k Context',
    },
    {
      id: 'mistralai/mistral-codestral-22b',
      name: 'Mistral Codestral 22B',
      contextLength: 32000,
      inputPrice: 0.2,
      outputPrice: 0.2,
      tags: ['FIM Infill', '32k Context'],
      description: '22B · Fill-in-Middle',
    },
    {
      id: 'nvidia/llama-3.1-nemotron-70b-instruct',
      name: 'Nemotron 70B',
      contextLength: 128000,
      inputPrice: 0.4,
      outputPrice: 0.4,
      tags: ['Tool Calling', '128k Context'],
      description: 'NVIDIA tuned Llama',
    },
  ],
  openai: [
    {
      id: 'gpt-5.2',
      name: 'GPT-5.2',
      contextLength: 400000,
      inputPrice: 1.25,
      outputPrice: 10,
      tags: ['Reasoning', 'Tool Calling', '400k Context'],
      description: 'Flagship general reasoning',
    },
    {
      id: 'gpt-5-mini',
      name: 'GPT-5 mini',
      contextLength: 400000,
      inputPrice: 0.25,
      outputPrice: 2,
      tags: ['Fast', 'Tool Calling'],
      description: 'Cost optimized',
    },
    {
      id: 'gpt-4.1',
      name: 'GPT-4.1',
      contextLength: 1000000,
      inputPrice: 2,
      outputPrice: 8,
      tags: ['Long Context', '1M'],
      description: 'Long-context coding',
    },
    {
      id: 'o4-mini',
      name: 'o4-mini',
      contextLength: 200000,
      inputPrice: 1.1,
      outputPrice: 4.4,
      tags: ['Reasoning', 'Math'],
      description: 'Compact reasoning model',
    },
  ],
  openrouter: [
    {
      id: 'anthropic/claude-sonnet-4.5',
      name: 'Claude Sonnet 4.5',
      contextLength: 200000,
      inputPrice: 3,
      outputPrice: 15,
      tags: ['Agentic', 'Tool Calling', '200k Context'],
      description: 'Strong coding agent',
    },
    {
      id: 'deepseek/deepseek-r1',
      name: 'DeepSeek R1',
      contextLength: 128000,
      inputPrice: 0.55,
      outputPrice: 2.19,
      tags: ['Reasoning', 'Open Weights'],
      description: 'Reasoning specialist',
    },
    {
      id: 'google/gemini-2.5-pro',
      name: 'Gemini 2.5 Pro',
      contextLength: 1000000,
      inputPrice: 1.25,
      outputPrice: 10,
      tags: ['Long Context', 'Multimodal'],
      description: '1M context',
    },
  ],
  groq: [
    {
      id: 'llama-3.3-70b-versatile',
      name: 'Llama 3.3 70B',
      contextLength: 128000,
      inputPrice: 0.59,
      outputPrice: 0.79,
      tags: ['Fast', 'Tool Calling'],
      description: 'Versatile 70B',
    },
    {
      id: 'moonshotai/kimi-k2-instruct',
      name: 'Kimi K2',
      contextLength: 131072,
      inputPrice: 1,
      outputPrice: 3,
      tags: ['Agentic', 'Tool Calling'],
      description: 'Open agentic model',
    },
  ],
  together: [
    {
      id: 'Qwen/Qwen3-Coder-480B-A35B-Instruct',
      name: 'Qwen3 Coder 480B',
      contextLength: 262144,
      inputPrice: 2,
      outputPrice: 2,
      tags: ['Code Specialized', 'Tool Calling'],
      description: 'Large coding MoE',
    },
    {
      id: 'deepseek-ai/DeepSeek-R1',
      name: 'DeepSeek R1',
      contextLength: 163840,
      inputPrice: 3,
      outputPrice: 7,
      tags: ['Reasoning'],
      description: 'Reasoning model',
    },
  ],
  fireworks: [
    {
      id: 'accounts/fireworks/models/deepseek-r1',
      name: 'DeepSeek R1',
      contextLength: 160000,
      inputPrice: 3,
      outputPrice: 8,
      tags: ['Reasoning', 'Tool Calling'],
      description: 'Fireworks hosted',
    },
    {
      id: 'accounts/fireworks/models/qwen3-coder-480b-a35b-instruct',
      name: 'Qwen3 Coder 480B',
      contextLength: 256000,
      inputPrice: 0.9,
      outputPrice: 0.9,
      tags: ['Code Specialized'],
      description: 'Large coding MoE',
    },
  ],
  ollama: [
    {
      id: 'qwen2.5-coder:7b',
      name: 'Qwen 2.5 Coder 7B',
      contextLength: 32768,
      tags: ['Local', 'Code Specialized'],
      description: 'Runs on device-hosted Ollama',
    },
    {
      id: 'llama3.2:3b',
      name: 'Llama 3.2 3B',
      contextLength: 131072,
      tags: ['Local', 'Fast'],
      description: 'Small local model',
    },
  ],
  custom: [
    {
      id: 'default',
      name: 'default',
      contextLength: 32768,
      tags: ['Custom'],
      description: 'Provided by your endpoint',
    },
  ],
};
