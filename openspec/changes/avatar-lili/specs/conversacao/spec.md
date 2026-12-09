# Spec Delta

## MODIFIED Requirements

### Requirement: Personalidade configurável por system prompt

O sistema SHALL aplicar um system prompt configurável, sem que a troca de personalidade exija mudança no código de conversa, e SHALL usar esse system prompt em todas as respostas da sessão. O system prompt padrão SHALL apresentar a assistente como **Lili**, uma assistente pessoal de inteligência artificial da Koinonia Dev ("Você é a Lili, uma assistente pessoal de inteligência artificial da Koinonia Dev. Responda em português brasileiro, de forma clara, amigável e direta.").

#### Scenario: Personalidade alterada por configuração

- **WHEN** o system prompt é alterado na configuração e uma nova mensagem é enviada
- **THEN** a resposta do LLM segue a nova personalidade definida

#### Scenario: Saudação padrão apresenta a Lili

- **WHEN** a assistente responde a uma apresentação com o system prompt padrão
- **THEN** ela se apresenta como Lili, da Koinonia Dev
