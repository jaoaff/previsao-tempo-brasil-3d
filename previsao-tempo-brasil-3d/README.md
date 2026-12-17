# Previsão do tempo — Mapa 3D do Brasil (v3)

Aplicação web de previsão do tempo construída com **HTML, CSS e JavaScript puros** (sem frameworks obrigatórios), apresentando um mapa 3D interativo do Brasil em estilo Google Earth com consulta em tempo real para qualquer estado e município.

## Melhorias da Versão 3

- **Leitura 100% livre no mapa 3D (separação vertical em torno do pin):**
  - **Quadro de informações abaixo do pin:** o card flutuante com cidade, estado, dia da semana e dados climáticos agora é ancorado **embaixo** do pin que marca o local (`anchor: "top"`, `offset: [0, -10]`), ligado por uma haste luminosa descendente.
  - **Animação climática acima do pin:** a nuvem de chuva (com gotas e relâmpago), o solzinho com raios giratórios e a nuvem com sol atrás foram deslocados para cima do pin, encerrando a queda das gotas e efeitos antes do pin para nunca sobrepor o texto do card.
- Mantém o **efeito gaveta 3D** no estado selecionado e a atualização instantânea das animações e dados ao clicar em qualquer dia da previsão de 7 dias.

## Como Executar

1. Extraia o arquivo `previsao-tempo-brasil-3d-v3.zip`.
2. Abra `index.html` diretamente no navegador, ou inicie um servidor estático local:
   ```bash
   cd previsao-tempo-brasil-3d
   python -m http.server 8080
   ```
