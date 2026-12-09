# Spec Delta

## MODIFIED Requirements

### Requirement: Segredos fora do versionamento

O repositório SHALL ignorar, por `.gitignore`, arquivos de ambiente com valores reais, credenciais, modelos RVC (`.pth` e `.index`), arquivos de voz e gravações pessoais, modelos 3D do avatar (`.glb`, `.gltf`, `.fbx`, `.vrm`) e fotos da Lili. As fotos da Lili SHALL NOT entrar na árvore do repositório em nenhum lugar.

#### Scenario: Arquivo sensível não entra no Git

- **WHEN** o desenvolvedor cria um arquivo `.env` com um valor real, um modelo `.pth` e uma gravação na árvore do projeto
- **THEN** o Git os ignora e eles não aparecem como arquivos a versionar

#### Scenario: Modelo do avatar não entra no Git

- **WHEN** o desenvolvedor coloca o arquivo do modelo do avatar (`.glb`) na árvore do projeto
- **THEN** o Git ignora o arquivo e ele não aparece como arquivo a versionar
