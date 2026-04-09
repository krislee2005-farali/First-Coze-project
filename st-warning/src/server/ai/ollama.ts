/**
 * Ollama AI 集成模块
 * 支持 qwen3:4b 等模型，自动过滤思考信息
 */

import axios from 'axios';

export interface OllamaConfig {
  baseUrl: string;      // Ollama 服务地址，默认 http://localhost:11434
  model: string;       // 模型名称，默认 qwen3:4b
  timeout: number;      // 超时时间(ms)
}

export interface AIAnalysisResult {
  success: boolean;
  content: string;
  error?: string;
  model: string;
  duration?: number;
}

const DEFAULT_CONFIG: OllamaConfig = {
  baseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
  model: process.env.OLLAMA_MODEL || 'qwen3:4b',
  timeout: 60000
};

/**
 * Ollama 客户端
 */
export class OllamaClient {
  private config: OllamaConfig;
  private baseUrl: string;

  constructor(config: Partial<OllamaConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    // 移除末尾斜杠
    this.baseUrl = this.config.baseUrl.replace(/\/$/, '');
  }

  /**
   * 检查 Ollama 服务是否可用
   */
  async checkHealth(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.baseUrl}/api/tags`, {
        timeout: 5000
      });
      return response.status === 200;
    } catch {
      return false;
    }
  }

  /**
   * 获取可用模型列表
   */
  async getModels(): Promise<string[]> {
    try {
      const response = await axios.get(`${this.baseUrl}/api/tags`, {
        timeout: 5000
      });
      return response.data.models?.map((m: any) => m.name) || [];
    } catch {
      return [];
    }
  }

  /**
   * 生成文本（使用 /generate 端点）
   */
  async generate(prompt: string, options?: {
    system?: string;
    temperature?: number;
    top_p?: number;
    max_tokens?: number;
  }): Promise<AIAnalysisResult> {
    const startTime = Date.now();

    try {
      const response = await axios.post(
        `${this.baseUrl}/api/generate`,
        {
          model: this.config.model,
          prompt,
          system: options?.system,
          stream: false,
          options: {
            temperature: options?.temperature ?? 0.7,
            top_p: options?.top_p ?? 0.9,
            num_predict: options?.max_tokens ?? 2048
          }
        },
        {
          timeout: this.config.timeout
        }
      );

      const duration = Date.now() - startTime;
      const rawContent = response.data.response || '';

      return {
        success: true,
        content: this.cleanThinkContent(rawContent),
        model: this.config.model,
        duration
      };
    } catch (error: any) {
      return {
        success: false,
        content: '',
        error: error.message || '请求失败',
        model: this.config.model,
        duration: Date.now() - startTime
      };
    }
  }

  /**
   * 对话生成（使用 /chat 端点）
   */
  async chat(messages: Array<{
    role: 'user' | 'assistant' | 'system';
    content: string;
  }>, options?: {
    temperature?: number;
  }): Promise<AIAnalysisResult> {
    const startTime = Date.now();

    try {
      const response = await axios.post(
        `${this.baseUrl}/api/chat`,
        {
          model: this.config.model,
          messages,
          stream: false,
          options: {
            temperature: options?.temperature ?? 0.7
          }
        },
        {
          timeout: this.config.timeout
        }
      );

      const duration = Date.now() - startTime;
      const rawContent = response.data.message?.content || '';

      return {
        success: true,
        content: this.cleanThinkContent(rawContent),
        model: this.config.model,
        duration
      };
    } catch (error: any) {
      return {
        success: false,
        content: '',
        error: error.message || '请求失败',
        model: this.config.model,
        duration: Date.now() - startTime
      };
    }
  }

  /**
   * 过滤掉思考内容 (qwen3模型的思考标签)
   * 
   * qwen3 模型会输出类似以下的思考内容：
   * <think>
   *   这是思考过程...
   * </think>
   * 
   * 我们需要提取标签外的内容作为最终结果
   */
  cleanThinkContent(content: string): string {
    if (!content) return '';

    // 移除 <think>...</think> 标签及其内容
    let cleaned = content.replace(/<think>[\s\S]*?<\/think>/gi, '');
    
    // 移除可能残留的空白
    cleaned = cleaned.trim();

    // 如果清理后为空，返回原文（兼容非思考模型）
    if (!cleaned && content.trim()) {
      return content.trim();
    }

    return cleaned;
  }

  /**
   * 获取当前配置
   */
  getConfig(): OllamaConfig {
    return { ...this.config };
  }

  /**
   * 更新配置
   */
  updateConfig(config: Partial<OllamaConfig>): void {
    this.config = { ...this.config, ...config };
    if (config.baseUrl) {
      this.baseUrl = config.baseUrl.replace(/\/$/, '');
    }
  }
}

// 默认客户端实例
export const ollamaClient = new OllamaClient();

/**
 * 创建自定义配置的客户端
 */
export function createOllamaClient(config: Partial<OllamaConfig>): OllamaClient {
  return new OllamaClient(config);
}
