# 🚧 Simulador 3D de Sinalização de Obras em Rodovias

Aplicação web que permite **selecionar um ponto de uma rodovia no mapa**, montar o
**canteiro de obras com sinalização conforme a norma DNIT** e visualizar em **3D**
como o **tráfego se comporta após a sinalização** — formação de fila, redução de
velocidade, capacidade do gargalo e nível de serviço.

![Vista do motorista](assets/preview-driver.png)
![Vista aérea](assets/preview-aerial.png)

---

## ✨ Funcionalidades

- **Seleção no mapa** (Leaflet + OpenStreetMap, gratuito): clique, busca por
  endereço/rodovia e geocodificação reversa para identificar o trecho.
- **Google Street View / Maps** (opcional): cole uma chave da API do Google Maps
  para visualizar o ponto em Street View; sem chave, abre o local no Google Maps.
- **Cena 3D** (Three.js): rodovia com 1–5 faixas, marcações viárias, iluminação,
  período diurno/noturno e múltiplas câmeras (aérea, motorista, lateral, livre).
- **Sinalização de obras conforme DNIT**, posicionada automaticamente:
  - sequência de placas de **advertência** ("OBRAS À FRENTE") e de **redução
    escalonada de velocidade**;
  - **taper (cone) de transição** com comprimento e espaçamento calculados a
    partir da velocidade da via e do número de faixas bloqueadas;
  - **seta luminosa / painel de mensagem**, **barreiras (New Jersey)** e
    **cones** ao longo do canteiro;
  - **área de obra** com máquina, trabalhadores e escavação.
- **Simulação microscópica de tráfego** (modelo *Intelligent Driver Model* +
  lógica de *merge* tipo zíper): veículos surgem conforme a demanda, reduzem a
  velocidade, fazem a convergência de faixas e formam fila no gargalo.
- **Métricas em tempo real**: demanda, vazão no gargalo, capacidade, velocidade
  média, comprimento da fila, atraso médio e **nível de serviço (A–F)**.
- **Modo comparação** "SEM sinalização adequada": demonstra o impacto de uma obra
  mal sinalizada (frenagens tardias, convergência abrupta, menor capacidade).

---

## ▶️ Como executar

O app usa ES modules, então precisa ser servido por HTTP (não abra via `file://`).

```bash
cd simulador

# Opção 1 — Node (sem dependências extras)
node server.mjs            # http://localhost:8080

# Opção 2 — Python
python3 -m http.server 8080
```

As bibliotecas Three.js e Leaflet já estão **embarcadas em `vendor/`**, então o
3D funciona offline. Apenas o **mapa (tiles do OpenStreetMap)**, a **busca de
endereços** e o **Street View** exigem acesso à internet.

---

## 🗺️ Fluxo de uso

1. **Mapa** — busque ou clique no ponto da obra na rodovia e clique em
   *"Gerar simulação 3D"*.
2. **Configuração** — ajuste faixas, velocidade da via, faixas bloqueadas, lado e
   extensão da obra, velocidade na obra, elementos de sinalização, demanda de
   tráfego e percentual de pesados. Clique em *"Aplicar configuração"*.
3. **Observe** — acompanhe o HUD de tráfego e troque de câmera. Ative *"SEM
   sinalização adequada"* para comparar cenários.

---

## 📐 Base normativa e modelo

### Sinalização (DNIT)
- **Comprimento do taper** de transição: `L = (V / 1.6) · W` para `V ≥ 60 km/h`
  e `L = (V² / 155) · W` para `V < 60 km/h`, onde `V` é a velocidade da via e
  `W` a largura total bloqueada — aproximação do *Manual de Sinalização de Obras
  e Emergências em Rodovias* (DNIT) / MUTCD.
- **Espaçamento de cones** e **distância das placas** escalonadas pela velocidade.

### Tráfego (`src/traffic.js`)
- **Car-following:** *Intelligent Driver Model* (IDM), com parâmetros distintos
  para automóveis e veículos pesados.
- **Convergência (merge):** aceitação de brecha tipo MOBIL, com urgência
  crescente em direção ao ponto de cessão (zíper) no fim do taper.
- **Capacidade do gargalo:** ~1500 veíc/h/faixa aberta, ajustada por percentual
  de pesados e velocidade de obra.
- **Nível de serviço (A–F):** derivado da saturação (v/c) e do comprimento da
  fila, na lógica do HCM para zonas de obra.

> O modelo é uma **aproximação educativa/demonstrativa** — não substitui um
> estudo de engenharia de tráfego para projeto executivo.

---

## 🧱 Estrutura

```
simulador/
├── index.html          # telas (mapa + simulação)
├── assets/style.css
├── server.mjs          # servidor estático de desenvolvimento
├── vendor/             # Three.js + OrbitControls + Leaflet (embarcados)
└── src/
    ├── config.js       # constantes, normas e cálculos de sinalização
    ├── map.js          # seleção de local (Leaflet) + Street View
    ├── highway.js      # geometria 3D da rodovia
    ├── signage.js      # cones, placas, barreiras, seta, área de obra
    ├── traffic.js      # motor da simulação (IDM + merge + métricas)
    ├── scene.js        # cena Three.js, câmeras, render loop, veículos
    ├── ui.js           # leitura da configuração e HUD
    └── main.js         # orquestração das telas
```

---

## 🧪 Testes

```bash
node test/model.mjs        # comportamento do modelo por nível de demanda
node test/stability.mjs    # estabilidade entre execuções
npm run test:smoke         # teste de fumaça no navegador (requer Playwright)
```

`model.mjs` e `stability.mjs` rodam o motor de tráfego puro em Node, sem
dependências externas.
