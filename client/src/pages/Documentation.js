import React from 'react';
import './Documentation.css';
import { OTOKAR_AXES } from '../components/otokarAxes';
import { KAWASAKI_SPECS, UR10E_SPECS } from '../components/robotDetails';
import { useLanguage } from '../LanguageContext';
import { Anchor, Callout, DocSidebar, SpecTable } from './docKit';

/*
 * Technical guide, laid out like the Node.js / GitHub docs: a sticky table of
 * contents on the left, one long page of sections on the right, each heading
 * linkable (the layout pieces are in docKit.js, shared with the VR page). The
 * inspection axis table is generated from the runtime axis definitions, so the guide cannot drift
 * from what the twin actually runs.
 */
const LOGO = `${process.env.PUBLIC_URL}/assets/logo/`;

const SECTIONS = [
  { id: 'matisse', title: 'About MATISSE' },
  { id: 'labs', title: 'ESOGU laboratories' },
  { id: 'ur10e', title: 'UR10e' },
  { id: 'kawasaki', title: 'Kawasaki RS005L' },
  { id: 'inspection-cell', title: 'Inspection cell' },
  { id: 'confidentiality', title: 'Confidentiality and model use' },
  { id: 'credits', title: 'Credits and licences' },
];

function LabCard({ logo, name, full, href }) {
  return (
    <a className="doc-lab" href={href} target="_blank" rel="noopener noreferrer">
      <img src={LOGO + logo} alt="" />
      <span>
        <strong>{name}</strong>
        <small>{full}</small>
        <em>{href.replace(/^https?:\/\//, '').replace(/\/$/, '')}</em>
      </span>
    </a>
  );
}

export default function Documentation() {
  const { language } = useLanguage();
  const tr = language === 'tr';
  const monitoringTitle = tr ? 'Varlıklar ve telemetri' : 'Assets and telemetry';
  const historyTitle = tr ? 'Kayıt, tekrar oynatma ve analiz' : 'Recording, replay and analytics';
  const graphicsTitle = tr ? 'Sunum, aydınlatma ve XR' : 'Presentation, lighting and XR';
  const copilotTitle = tr ? 'Endüstriyel AI Asistanı ve bilgi grafiği' : 'Industrial AI Copilot and knowledge graph';
  const verificationTitle = tr ? 'Doğrulama ve Geçerleme Merkezi' : 'Verification & Validation Center';
  const sections = [
    SECTIONS[0],
    { id: 'monitoring', title: monitoringTitle },
    { id: 'history', title: historyTitle },
    { id: 'graphics-xr', title: graphicsTitle },
    { id: 'ai-copilot', title: copilotTitle },
    { id: 'verification', title: verificationTitle },
    ...SECTIONS.slice(1),
  ];
  return (
    <div className="doc-page">
      <DocSidebar label={tr ? 'Teknik kılavuz' : 'Technical guide'} sections={sections} />

      <article className="doc-content">
        <header className="doc-hero">
          <p className="doc-kicker">MATISSE IFARLAB-EDIH Monitoring Tool</p>
          <h1>Technical guide</h1>
          <p className="doc-lead">
            This 3D digital twin includes the IFARLAB workcell at Eskişehir Osmangazi
            University and a bus-body inspection cell developed within MATISSE. This guide
            describes the robots it models and the terms under which the industrial models may be
            used.
          </p>
        </header>

        <Anchor id="matisse">About MATISSE</Anchor>
        <p>
          MATISSE is a European collaborative research project on model-based digital twins for the
          early verification and validation of industrial systems. Eskişehir Osmangazi University
          (ESOGU) developed this demonstrator to bring a university robot cell and an industrial
          inspection use case into one interactive model.
        </p>
        <p>
          Project website: <a href="https://matisse-kdt.eu/" target="_blank" rel="noopener noreferrer">matisse-kdt.eu</a>
        </p>

        <Anchor id="monitoring">{monitoringTitle}</Anchor>
        <p>{tr
          ? 'Robot izleme panelindeki Varlıklar sekmesinde ekipmanları hücreye veya türüne göre bulabilirsiniz. Bir varlığı seçerek bilgilerini, kamera açısını ve varsa teknik kılavuz bağlantısını açabilirsiniz.'
          : 'Open Assets in Robot monitoring to find equipment by cell or type. Select an asset to see its details, focus the camera, or open the technical reference when available.'}</p>
        <p>{tr
          ? 'İzleme istasyonundaki UR10e ve Kawasaki, MongoDB kaynaklı eklem açılarını SSE üzerinden alır. Açılar derece, ray konumları metre cinsindedir. Canlı göstergesi için bağlantının açık ve kaynak örneğinin 10 saniyeden yeni olması gerekir. Bağlantı kesilirse veya veri eskirse son geçerli poz korunur. Diğer robotlar simülasyonla hareket eder.'
          : 'The monitoring station’s UR10e and Kawasaki receive joint angles from MongoDB over SSE. Angles are in degrees and rail positions in metres. Live requires an open connection and a source sample less than 10 seconds old. The last valid pose persists if the connection drops or the sample ages. Other robots follow simulation.'}</p>
        <p>{tr
          ? 'Telemetri panelindeki kısa grafik, bu oturumda alınan eklem örneklerini gösterir. Kamera önizlemeleri 3B sahneden üretilir. Araçtaki kontroller yalnızca görüntüleyiciyi ve simülasyonu etkiler.'
          : 'The telemetry chart shows recent joint samples received in this session. Camera previews are rendered from the 3D scene. The tool’s controls affect the viewer and simulations only.'}</p>
        <p>{tr
          ? 'Harita, sahnedeki altı hücreyi ve kameranın yönünü gösterir. İnceleme bölümünde iki yüzey noktası seçerek metre veya milimetre cinsinden model mesafesi ölçebilir, ekipmanı izole edebilir ve bir kesit düzlemi uygulayabilirsiniz. Kamera menüsü ortografik açıları, kalite profillerini ve performans tanılamasını açar.'
          : 'The factory map displays the six workcells and the viewing direction. In Engineering view, select two surfaces to measure model distances in metres or millimetres, isolate equipment or clip a section plane. The Camera menu offers orthographic views, rendering quality and performance diagnostics.'}</p>

        <Anchor id="history">{historyTitle}</Anchor>
        <p>{tr
          ? 'Fabrika araç çubuğunda Geçmiş’i açın. Oturum kaydedici, başlattığınız andan itibaren kabul edilen SSE örneklerini sekme belleğinde saklar. Kayıt durduğunda kaydı yükleyebilir, JSON veya CSV olarak dışa aktarabilir ve temizleyebilirsiniz. Üretim arşivi kullanılamıyor. Sentetik gösterim ve içe aktarılan dosyalar kaynak etiketiyle görüntülenir.'
          : 'Open History in the factory toolbar. After you start the session recorder, it keeps accepted SSE samples in this tab. Stop the recording to load, export as JSON or CSV, or clear it. The production archive is unavailable. Synthetic demonstrations and imported files display a provenance label.'}</p>
        <p>{tr
          ? 'Zaman çizelgesi, eklem grafikleri ve olaylar aynı UTC imlecini kullanır. En az 10 saniyelik örnek aralığı boşluk olarak işaretlenir. Takım ucu (TCP) izi modelden hesaplanır. Canlıya dön, izleme istasyonundaki en son geçerli pozu gösterir.'
          : 'The timeline, joint charts and events share a UTC cursor. A source interval of at least 10 seconds is marked as a gap. The tool-centre point (TCP) path is calculated from the 3D model. Return to live shows the monitoring station’s latest valid pose.'}</p>

        <Anchor id="graphics-xr">{graphicsTitle}</Anchor>
        <p>{tr
          ? 'Kamera menüsündeki Sunum ve ortam paneli beş simüle aydınlatma koşulu sunar (Standart, Gün ışığı, Kapalı gökyüzü, Akşam vardiyası, Sunum). Bu seçenekler yalnızca görsel ön ayarlardır; gerçek ortam sensörü ölçümü değildir. Sunumu başlat seçeneği yardımcı panelleri daraltır, kamera açılarını ve Rehberli Turu sunar, çıkışta önceki kamera pozunu ve panelleri geri yükler.'
          : 'Presentation and environment in the Camera menu offers five simulated lighting presets (Standard, Daylight, Overcast daylight, Evening shift, Presentation). These are visual presets rather than live facility sensor readings. Start presentation hides nonessential panels, offers camera presets and the Guided Tour, and restores the prior camera pose and panels on exit.'}</p>
        <p>{tr
          ? 'Yerel PNG yakalama yalnızca kullanıcı izin onayı verdikten sonra mevcut 3B tuvali indirir ve dışa aktarma yüklemesi yapmaz. Kalite ve tanılama paneli isteğe bağlı uyarlanabilir çözünürlük içerir. Fabrika sesi ve XR bölümünde ana, ortam ve ekipman ses kazançları, VR performans göstergesi ve yavaş VR yürüyüşü ayarlanabilir; ortam sesleri kayıtlı örneklerle simüle edilir.'
          : 'Local PNG capture downloads the current 3D canvas only after permission confirmation and performs no automatic upload. Quality and diagnostics offers optional adaptive resolution. Factory audio and XR exposes separate master, ambient and equipment gains, a VR performance display and slower VR walking; all soundscape tracks are simulated from recorded samples.'}</p>

        <Anchor id="ai-copilot">{copilotTitle}</Anchor>
        <p>{tr
          ? 'Dijital İkiz Asistanı varsayılan olarak çevrimdışı deterministik modda çalışır; başlangıçta harici bir AI modeli yüklemez ve izin listeli dokümantasyon indeksini yalnızca panel açıldığında tembel olarak getirir. İsteğe bağlı yerel veya bulut sağlayıcılar yalnızca sunucu tarafı ortam değişkenleriyle etkinleştirilebilir; istemci paketlerinde API anahtarı saklanmaz.'
          : 'The Digital Twin Assistant runs in offline deterministic mode by default, loads no external AI runtime during startup, and lazily fetches the allowlisted documentation index only when opened. Optional local or cloud providers require explicit server-side configuration; no API keys are stored in client bundles.'}</p>
        <p>{tr
          ? 'Yanıtlar kayıtlı varlık grafiği, çalışma zamanı telemetri durumu ve yalnızca izin verilen dokümantasyon parçalarıyla temellendirilir. Gizli kaynak CAD dosyaları, .env kimlik bilgileri ve yetkisiz kayıtlar indekslemeden hariç tutulur. Her yanıt açık veri sınıflandırması, kaynak alıntıları, bilinen araştırma sınırları ve yalnızca salt okunur 3B görselleştirme eylemleri sunar; OEE, RUL, enerji tüketimi veya ekipman sağlık puanı üretilmez.'
          : 'Responses are grounded in the registered asset knowledge graph, live/recorded telemetry metadata, and allowlisted documentation chunks. Confidential source CAD files, .env credentials, and unauthorized records are strictly excluded from indexing. Every response displays an explicit data classification, expandable citations, known engineering limitations, and allowlisted read-only 3D visualization actions; OEE, RUL, energy consumption, and equipment health scores are never fabricated.'}</p>
        <p>{tr
          ? 'Raporlar sekmesi deterministik hesaplamalarla yerel Markdown ve JSON mühendislik raporları üretir ve hiçbir veriyi dış sunuculara yüklemez.'
          : 'The Reports tab generates local Markdown and JSON engineering reports from deterministic calculations without uploading session data.'}</p>

        <Anchor id="verification">{verificationTitle}</Anchor>
        <p>{tr
          ? 'D&G Merkezi gereksinimleri, yürütülen deneyleri ve onaylı kanıt üstverisini yazılım ve model revizyonuna bağlar. Yazılım doğrulaması, model hesapları ve fiziksel geçerleme farklı kanıt sınıflarına sahiptir.'
          : 'The V&V Center links requirements, recorded experiments, and approved evidence metadata to software and model revisions. Software verification, model calculations, and physical validation use distinct evidence classes.'}</p>
        <p>{tr
          ? 'Sentetik test modu yerel ve isteğe bağlıdır. Fiziksel ölçüm karşılaştırmaları yetkili kaynak, ortak koordinat referansı, birim ve belirsizlik gerektirir. Kullanıcı kabulü ve fiziksel geçerleme açık öğeler olarak gösterilir.'
          : 'Synthetic test mode is local and opt-in. Physical comparisons require authorized data, a common coordinate frame, units, and measurement uncertainty. Manual acceptance and physical validation are tracked as open items.'}</p>
        <p><a href="/vv/">{verificationTitle}</a></p>

        <Anchor id="labs">ESOGU laboratories</Anchor>
        <div className="doc-labs">
          <LabCard logo="logo3.png" name="ESOGU" full="Eskişehir Osmangazi University" href="https://www.ogu.edu.tr/" />
          <LabCard logo="asrlab-emblem.png" name="ASRLab" full="ESOGU research laboratory" href="https://srlab.ogu.edu.tr/" />
          <LabCard logo="ifarlab.webp" name="IFARLAB" full="Intelligent Factory and Robotics Laboratory" href="https://ifarlab.ogu.edu.tr/" />
        </div>

        <Anchor id="ur10e">
          <img className="doc-h2-logo" src={`${LOGO}ur_icon.png`} alt="" />
          UR10e
        </Anchor>
        <p>
          A collaborative 6-axis arm by Universal Robots, mounted on a linear 7th-axis carriage. It
          carries a 2-finger gripper and a SICK camera on its flange.
        </p>
        <SpecTable rows={UR10E_SPECS} />

        <Anchor id="kawasaki">
          <img className="doc-h2-logo is-wide" src={`${LOGO}kawasaki_icon.png`} alt="" />
          Kawasaki RS005L
        </Anchor>
        <p>
          A compact 6-axis industrial arm mounted on an OTA AGV mobile base, which itself rides a
          floor rail. The arm carries a SCHUNK EGP-50 gripper.
        </p>
        <SpecTable rows={KAWASAKI_SPECS} />

        <Anchor id="inspection-cell">Inspection cell</Anchor>
        <p>
          Two 5-axis portal (gantry) robots on parallel runways straddle a bus body in white. Each
          carries a sensor head with Basler ace, Intel RealSense D455 and SICK DT35 components.
          The table shows the axis ranges and speeds used in the simulation.
        </p>
        <table className="doc-table is-grid">
          <thead>
            <tr><th>Axis</th><th>Name</th><th>Range</th><th>Speed</th><th>Limit</th></tr>
          </thead>
          <tbody>
            {OTOKAR_AXES.map((axis, i) => (
              <tr key={axis.id}>
                <td><code>{axis.deckName}</code> {i + 1}</td>
                <td>{axis.label}</td>
                <td>{axis.kind === 'linear' ? `0 to ${(axis.max / 1000).toFixed(2)} m` : `${axis.min}° to ${axis.max}°`}</td>
                <td>{axis.speed} {axis.motionUnit}</td>
                <td>{axis.maxSpeed} {axis.motionUnit}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul>
          <li><strong>R1, underbody:</strong> column low, arm extended under the floor pan, camera turned up; slides along the body while scanning.</li>
          <li><strong>R2, roof:</strong> arm through the window band into the cabin, camera turned up at the roof; pans, nods, rises and traces rings on the roof panel.</li>
        </ul>

        <Anchor id="confidentiality">Confidentiality and model use</Anchor>
        <Callout kind="danger" title="Unauthorised use and redistribution">
          Third-party models, textures and logos remain subject to their individual licences and
          confidentiality agreements. Extracting, copying, reusing, reselling or redistributing
          these assets outside the permitted terms requires prior permission from the relevant
          rights holder.
        </Callout>
        <Callout kind="note" title="Confidential industrial data">
          The inspection cell's gantry robots, bus body and placement data derive from engineering
          CAD shared with ESOGU for MATISSE under a confidentiality agreement.
        </Callout>
        <ul>
          <li>The models may be used only for the MATISSE project and its authorised demonstrations.</li>
          <li>They may not be extracted, copied, redistributed, reverse-engineered or used to reproduce the equipment.</li>
          <li>The source STEP files are not part of the repository; only the converted meshes needed to render the cell are shipped, and they carry the same restrictions.</li>
          <li>Screenshots or recordings showing the inspection cell outside the project require the partners' approval.</li>
          <li>The UR10e and Kawasaki meshes come from their public ROS description packages under those packages' own licences.</li>
        </ul>

        <Anchor id="credits">Credits and licences</Anchor>
        <ul>
          <li>The factory hall uses <strong>Warehouse</strong> by <strong>Zeps3D</strong>, purchased under the Fab Standard License and integrated into the scene. <a href="https://www.fab.com/listings/65f86256-7368-493b-9d76-cf006c6a17f2" target="_blank" rel="noopener noreferrer">Warehouse listing</a></li>
          <li>The Fab Standard License permits project integration under its terms and prohibits standalone resale or redistribution. Verify that the licence or separate permission covers public hosting or distribution of source Blender files or converted GLB files. <a href="https://www.fab.com/eula" target="_blank" rel="noopener noreferrer">Fab Standard License</a></li>
          <li>Props (forklift, fire extinguisher, first-aid kit, exit sign, traffic cone, wet-floor sign) from <a href="https://poly.pizza" target="_blank" rel="noopener noreferrer">Poly Pizza</a> under CC-BY 3.0 and CC0; authors are listed in <code>client/public/assets/props/CREDITS.md</code>.</li>
          <li>UR10e: <a href="https://github.com/UniversalRobots/Universal_Robots_ROS2_Description" target="_blank" rel="noopener noreferrer">Universal_Robots_ROS2_Description</a>.</li>
          <li>Robot and company names and logos belong to their respective owners and are used for identification only.</li>
        </ul>

      </article>
    </div>
  );
}
