# Hubble Space Telescope · May 2009

Abra **[Hubble-SM4.html](Hubble-SM4.html)** diretamente num navegador com WebGL 2. O arquivo contém o telescópio, as seis fotos de referência do modelo, seis imagens astronômicas, o mapa do céu e o simulador. É possível usar os dois modos sem internet. Os links externos de referência precisam de conexão.

## Observar o céu

1. Selecione **Observação** na barra superior. Para abrir diretamente nesse modo, use `Hubble-SM4.html#observacao`.
2. Escolha uma miniatura da NASA ou clique em um ponto do mapa. Clique em uma estrela ou no nome dela para centralizá-la. Arraste o céu, use as setas e ajuste a escala com a roda ou os botões de zoom. A escala do mapa é independente do campo do detector.
3. Para escolher um ponto exato, clique no quadro **AR / DEC** e informe ascensão reta e declinação J2000 em graus. O separador decimal pode ser ponto ou vírgula. Para explorar uma região perto do centro galáctico, experimente AR 266,4168° e DEC −29,008°.
4. Escolha um filtro isolado ou a composição em cores. Selecione o tempo por filtro e clique em **Iniciar captura**. Compare o mesmo alvo com 30 segundos e 20 minutos para observar a mudança de ruído. Os tempos simulados passam em poucos segundos.
5. Use **Original NASA** para comparar a captura com a reprodução da imagem publicada, quando disponível. **Salvar captura** baixa a simulação em PNG com os parâmetros e a origem. O ícone do relógio guarda as últimas oito capturas até fechar ou recarregar a página. Para cancelar ou voltar ao mapa, pressione Esc.

[Mapa de apontamento](qa/observacao.png) · [Captura dos Pilares da Criação](qa/captura.png) · [Exemplo de campo livre](qa/simulacao.png) · [Tela de celular](qa/ceu-celular.png)

### Como interpretar as imagens

O modelo representa o Hubble após a manutenção de maio de 2009. As seis imagens astronômicas foram publicadas em diferentes anos. O [catálogo local](observations/catalog.json) traz as coordenadas, o instrumento, o crédito e a fonte de cada imagem.

| Alvo | Imagem publicada | Instrumento |
| --- | --- | --- |
| M16 | [Pilares da Criação](https://science.nasa.gov/asset/hubble/2014-hubble-wfc3uvis-image-of-m16/) | WFC3/UVIS |
| M51 | [Galáxia do Redemoinho](https://science.nasa.gov/asset/hubble/out-of-this-whirl-the-whirlpool-galaxy-m51-and-companion-galaxy/) | ACS/WFC |
| M42 | [Nebulosa de Órion](https://science.nasa.gov/asset/hubble/orion-nebula-2/) | ACS/WFC e WFC3/IR |
| M104 | [Galáxia do Sombrero](https://science.nasa.gov/asset/hubble/the-majestic-sombrero-galaxy-m104/) | ACS/WFC |
| NGC 6302 | [Nebulosa da Borboleta](https://science.nasa.gov/asset/hubble/butterfly-emerges-from-stellar-demise-in-planetary-nebula-ngc-6302/) | WFC3/UVIS |
| NGC 5139 | [Ômega Centauri](https://science.nasa.gov/asset/hubble/omega-centauri/) | WFC3/UVIS |

A [guiagem do Hubble](https://science.nasa.gov/mission/hubble/observatory/design/pointing-control/) e a [formação de imagens em cores](https://science.nasa.gov/mission/hubble/overview/faqs/) orientam a sequência. O simulador ilustra o giro, a aquisição de duas estrelas-guia e a integração em tons de cinza. A miniatura tem a tampa frontal aberta e as portas de serviço fechadas. A inspeção 3D preserva sua própria configuração.

Para os alvos da NASA, os canais do JPEG já processado aproximam três filtros inspirados na WFC3/UVIS. A imagem mantém o enquadramento da publicação. O algoritmo de ruído combina sinal, fundo, corrente escura e leitura, seguindo a estrutura da [estimativa de exposição do STScI](https://hst-docs.stsci.edu/wfc3ihb/chapter-9-wfc3-exposure-time-calculation/9-6-estimating-exposure-times). As taxas de sinal são ilustrativas. A composição atribui azul ao F438W, verde ao F555W e vermelho ao F814W. Os dados não têm calibração científica.

O [mapa celeste](skydata/CREDITS.md) usa estrelas e constelações de catálogo e uma panorâmica da NASA. O campo livre cobre aproximadamente 3′ × 3′, com o norte para cima e o leste à esquerda. Preserva as posições das estrelas do catálogo dentro desse campo. As demais estrelas, galáxias e nuvens são sintéticas e reproduzíveis, com variação segundo a latitude galáctica. A simulação é local, sem comandar o Hubble, e omite órbita, bloqueios e limites de apontamento.

### Editar e testar o simulador

- Altere os alvos e créditos em `observations/catalog.json` e inclua os arquivos JPEG na mesma pasta. Aponte o campo `file` para o nome de cada arquivo.
- Edite o mapa em `src/sky.js`, os campos sintéticos em `src/field.js`, a sequência de exposição em `src/observe.js` e a interface em `src/observe.html` e `src/observe.css`. Execute `npm ci` e `npm run build` na pasta do projeto para gerar o HTML.
- Os testes usam Playwright e Chromium. Caso necessário, instale o navegador com `npx playwright install chromium` ou indique o executável em `CHROME_PATH`. Execute `node qa/observation.mjs` para testar somente a observação. `npm test` também verifica o modelo 3D. Veja o [relatório do simulador](qa/observation.json). Para comparar o ruído nos quatro tempos, execute `node qa/exposure.mjs`. O [teste em M16](qa/exposure.json) mede a raiz do erro quadrático médio (RMSE) na escala de 0 a 255 entre o resultado simulado e a imagem de referência.

## Inspect the telescope

- Drag to orbit, wheel or pinch to zoom, and right-drag or drag with two fingers to pan. The arrow keys rotate the model. **Home** restores the overview while preserving the panel positions.
- Select a row name to open and frame an assembly. A switch or a click on the movable part changes its position without reframing. Use **Ver sistema óptico** to hide the casing and main baffle. Select a mirror label to move closer.
- **Fotos da missão** opens an offline gallery. Select a photograph to change its framing. The first three views show the completed telescope. The next two show service operations. The last shows the mirror before installation.
- The bottom toolbar controls view reset, auto-rotation, zoom, labels, lighting and finishes. The download button exports the complete model in the current pose, including material edits. The custom orbital reflections and lights are specific to the viewer.

## Edit the model

**Hubble-SM4.blend** contains collections for the optical assembly, shell, equipment belt, aft hardware and appendages. In Blender select **Hubble | Panel controls** in the Outliner and expand **Object Properties → Custom Properties**. The six sliders run from closed at 0 to open at 1. They can be keyframed. The release pose has the aperture open and the servicing doors shut. F12 renders the supplied lighting. The file was created with Blender 5.2.1.

**Hubble-SM4.glb** is the portable version. It includes nested meshes, mapped materials and named moving groups. Joint metadata lives under each pivot's glTF extras. It describes the control ID, translation or rotation, axis, closed value and travel. Units are metres and radians. The Blender drivers are specific to the .blend file.

## Reference decisions

| Component | Basis and interpretation |
| --- | --- |
| Main silhouette | [NASA’s post-release photograph](https://science.nasa.gov/asset/hubble/bidding-hubble-farewell-after-servicing-mission-4-2009/) guided the opening view. The assembly steps from a roughly 3.1 m forward tube to a 4.3 m aft shroud. The silver forebody has displaced blanket segments and a normal map. The aft surfaces use finer seams, lower relief and gold-colored astronaut handrails. |
| Electrical power | [NASA’s electrical power overview](https://science.nasa.gov/mission/hubble/observatory/design/electrical-power/) gives 7.1 × 2.6 m per rigid wing. Each has four panels. The blue cell pattern and interconnects use mipmapped textures. Bay 2 exposes one of the two three-battery modules. |
| Equipment | The [SM4 guide, chapter 5](https://science.nasa.gov/wp-content/uploads/2023/06/sm4mediaguide.pdf#page=89) gives the belt layout. Ten equipment bays and two trunnion positions surround the tube. The replacement [SI C&DH](https://science.nasa.gov/missions/hubble/hubble-space-telescope-servicing-mission-4-science-instrument-command-and-data-handling-module/) travels on the inner face of the bay 10 door. |
| Science instruments | The [Goddard post-SM4 drawing](https://asd.gsfc.nasa.gov/archive/sm4/art/graphics/hub-bottom-postsm4.jpg) places STIS and NICMOS in axial 1 and 2, ACS and COS in 3 and 4. Two pairs of doors expose these instruments. WFC3 withdraws radially with its white radiator. The bench is exposed for inspection. |
| Optics | The [NASA optics overview](https://science.nasa.gov/mission/hubble/observatory/design/optics/) and [STScI focus model](https://www.stsci.edu/files/live/sites/www/files/home/hst/instrumentation/focus-and-pointing/documentation/_documents/SPIE-Cox-Focus-Model.pdf) inform the curved 2.4 m primary, 0.31 m secondary and 4.91 m vertex separation. The aperture rotates 105°. Baffles, spiders and the truss stay on the optical axis. |
| Aft bulkhead | The [release view from Atlantis](https://science.nasa.gov/image-detail/hubble-released-at-end-of-sm4/) guides the center capture ring, three support arms, covers, connection points and low-gain antenna. |

See [photo credits](references/README.md) for the original images. The textured finishes are procedural. The photographic exposures, changing Earth reflections and exact folds cannot be recovered from these views. The star field and light sources are illustrative. A local reflection probe gives the mirrors view-dependent reflections, with approximate light attenuation as the aperture closes. The viewer does not trace the imaging path.

This is an educational reconstruction. Fine mechanical dimensions, the solar-cell count and pitch, individual hardware shapes, wiring, labels, and service hatch angles and travel other than the 105° aperture are approximations. Intermediate poses interpolate the modeled mechanisms. The available photographs do not record every intermediate position or all the hardware hidden behind closed doors. No engineering clearances or servicing procedures are certified.

## Checks and reproduction

- Compare [the opening view with NASA](qa/match.png), [the panel travel sheet](qa/Panel-check.jpg) and [the Blender render](qa/Blender-preview.png).
- The offline Chromium check exercises rotation, zoom, camera presets, all six control paths, the photo gallery, lighting and the optics view. It samples each of eight joint transforms at 101 positions. For each assembly it compares nine rendered poses and repeats the closed, mid-travel and open views. The [measurements](qa/verification.json) use a 400 × 276 image of the WebGL canvas. Driver and display behavior can vary, particularly on very fine solar conductors viewed at grazing angles.
- The Blender conversion checks all eight drivers at five positions and restores the release pose. The reopen test reads the packed images, checks the drivers again and renders a small Cycles preview.
- To modify the procedural geometry, edit `src/optics.js`, `src/belt.js`, `src/aft.js` or `src/appendages.js`. The source axes are +Z toward the aperture, ±X along the array masts and ±Y along the high-gain antenna masts. Blender converts these to −Y, ±X and ±Z respectively.
- With Node.js installed, run `npm ci` and `npm run build` in this folder. For the browser tests, install the Playwright Chromium build or set `CHROME_PATH` to a compatible Chromium executable. Run `npm test`, `node qa/compare.mjs` and `node qa/layout.mjs`. Run `npm run export` to regenerate the GLB. From this directory run Blender with `--background --factory-startup --python-exit-code 1 --python qa/blender.py` to regenerate the .blend file. Back up hand edits before regenerating the outputs.


## Recorded results

The GLB contained 608 meshes and 309,599 triangles. The two mirror centers share the same axis and are 4.91 m apart. The static scan in `qa/geometry.mjs` found no duplicate nondegenerate triangles after rounding transformed vertices to 0.01 mm. Partial intersections can pass this test.

In Chromium, all 24 repeated-frame comparisons returned a mean pixel difference of zero. For a second check, the viewer sampled 25%, 50% and 75% travel for each control, with neighboring samples 0.008 percentage points to either side. The check flags a channel that changes by more than 48 levels while the neighboring samples agree within 5 levels. None of the 18 comparisons flagged an isolated flash. The checks used software WebGL and do not establish frame rates or flicker behavior on other GPUs.

Visual review of the [panel sheet](qa/Panel-check.jpg) against the [mission photographs](references/README.md) informed three changes. The drive blocks were moved out of the aperture, the camera was shifted aft to keep both pairs of instrument labels clear of the solar wing edges, and highlights were reduced to keep the folds distinct. The synthetic solar cells appear bluer than the very dark wings in the farewell photograph, and the reflection bands depend on the synthetic lighting. The axial door positions and black interior panels were compared to the servicing photo during COSTAR removal. The instrument behind that door is COS in the finished model.

The standalone file includes licenses for Three.js, Lucide, Inter and IBM Plex Mono. NASA photographs remain credited to NASA.


## Edição observatório

Esta branch reúne a edição em português, com modo de observação, painel de fotos e arquivos editáveis GLB e Blender. A [versão anterior](https://github.com/dandpb/hubble-sm4-viewer/tree/main) segue disponível em main. Para baixar esta edição, selecione a branch observatorio ou use o comando abaixo.

~~~sh
git clone --branch observatorio --single-branch https://github.com/dandpb/hubble-sm4-viewer.git
~~~

[Créditos do céu](skydata/CREDITS.md) · [Referências da missão](references/README.md)

## Licença

A [licença MIT](LICENSE) cobre o código autoral deste projeto. Fotografias, ilustrações, modelos, dados, áudio, vídeos, fontes e componentes de terceiros ficam fora dessa concessão. Consulte os créditos e as licenças que acompanham esses materiais.
