import * as layers from "./layers.js"
import { turfFunctions } from "./turfPractice.js"

let districtsLayer
let choroplethLayer
let heatMapLayer
let markersLayer
let activeWmsLayers = {}

let map = L.map('map', {
  center: [58.373523, 26.716045],
  zoom: 12,
  zoomControl: true
})

map.zoomControl.setPosition('topright')
// calling Turf function here
turfFunctions(map)

// create ONE custom pane for lower layers
map.createPane('districtsPane')
map.getPane('districtsPane').style.zIndex = 390

// BASE MAPS
const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: 'OpenStreetMap contributors'
}).addTo(map)

const satelliteLayer = L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  { maxZoom: 19 }
)

const topoLayer = L.tileLayer(
  'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
  { maxZoom: 17 }
)

const baseLayers = {
  "OpenStreetMap": osmLayer,
  "Satellite": satelliteLayer,
  "Topographic": topoLayer
}

// DEFAULT VIEW
function defaultMapSettings() {
  map.setView([58.373523, 26.716045], 12)
}
export { defaultMapSettings }

// DISTRICTS
async function loadDistrictsLayer() {
  const response = await fetch('geojson/tartu_city_districts_edu.geojson')
  const data = await response.json()

  districtsLayer = L.geoJson(data, {
    pane: 'districtsPane',   // ✅ lower pane
    style: function(feature) {
      return {
        fillColor: getDistrictColor(feature.properties.OBJECTID),
        fillOpacity: 0.5,
        weight: 1,
        color: 'grey'
      }
    },
    onEachFeature: function(feature, layer) {
      layer.bindPopup(feature.properties.NIMI || 'District')
    }
  })
}

// COLORS
function getDistrictColor(property) {
  switch (property) {
    case 1:  return '#e6194b' // Variku
    case 2:  return '#3cb44b' // Ropka
    case 3:  return '#4363d8' // Vaksali
    case 4:  return '#f58231' // Karlova
    case 5:  return '#911eb4' // Tähtvere
    case 6:  return '#46f0f0' // Veeriku
    case 7:  return '#f032e6' // Ihast(e)
    case 8:  return '#bcf60c' // Tammelinna
    case 9:  return '#fabebe' // Ränilinna
    case 10: return '#008080' // Ropka tööstuse
    case 11: return '#e6beff' // Kesklinna
    case 12: return '#9a6324' // Supilinna
    case 13: return '#fffac8' // Raadi-Kruusamäe
    case 14: return '#800000' // Jaamamõisa
    case 15: return '#aaffc3' // Annelinna
    case 16: return '#808000' // Ülejõe
    case 17: return '#ffd8b1' // Maarjamõisa
    case 30: return '#000075' // Kvissentali
    default: return '#ffffff'
  }
}

// CHOROPLETH
async function loadChoroplethLayer() {
  const response = await fetch('geojson/tartu_city_districts_edu.geojson')
  const data = await response.json()

  choroplethLayer = L.choropleth(data, {
    pane: 'districtsPane',   // ✅ same low pane
    valueProperty: 'TOWERS',
    scale: ['#e6ffe6', '#004d00'],
    steps: 11,
    mode: 'q',
    style: {
      color: '#fff',
      weight: 2,
      fillOpacity: 0.8,
    },
    onEachFeature: function(feature, layer) {
      layer.bindPopup('Value: ' + feature.properties.TOWERS)
    }
  })
}

// HEATMAp
async function loadHeatMapLayer() {
  const response = await fetch('geojson/tartu_city_celltowers_edu.geojson')
  const data = await response.json()

  const heatData = data.features.map(function(feature) {
    return [
      feature.geometry.coordinates[1],
      feature.geometry.coordinates[0],
      feature.properties.area || 1
    ]
  })

  heatMapLayer = L.heatLayer(heatData, {
    radius: 10,
    blur: 15,
    maxZoom: 17
  })
}

// MARKERS
async function loadMarkersLayer() {
  const response = await fetch('geojson/tartu_city_celltowers_edu.geojson')
  const data = await response.json()

  const geoJsonLayer = L.geoJson(data, {
    pointToLayer: function(feature, latlng) {
      return L.circleMarker(latlng, {
        radius: 5,
        fillColor: 'red',
        fillOpacity: 0.5,
        color: 'red',
        weight: 1
      })
    }
  })

  markersLayer = L.markerClusterGroup()
  markersLayer.addLayer(geoJsonLayer)
}

// WMS
function loadWmsLayers(layersList, overlayLayers) {
  layersList.forEach(layer => {

    const paneName = `${layer.layers}-pane`

    // only create pane once
    if (!map.getPane(paneName)) {
      map.createPane(paneName)
      map.getPane(paneName).style.zIndex = layer.zIndex
    }

    let newLayer = L.tileLayer.wms(layer.url, {
      version: layer.version,
      layers: layer.layers,
      format: layer.format,
      transparent: layer.transparent,
      pane: paneName
    })

    overlayLayers[layer.title.en] = newLayer
    activeWmsLayers[layer.layers] = false
  })
}

// INIT
async function initializeLayers() {

  await Promise.all([
    loadDistrictsLayer(),
    loadChoroplethLayer(),
    loadHeatMapLayer(),
    loadMarkersLayer()
  ])

  const overlayLayers = {
    "Markers": markersLayer,
    "Heatmap": heatMapLayer,
    "Choropleth layer": choroplethLayer,
    "Tartu districts": districtsLayer
  }

  loadWmsLayers(layers.wmsLayers, overlayLayers)

  const layerControl = L.control.layers(baseLayers, overlayLayers, {
    collapsed: false,
    position: 'topleft'
  })

  layerControl.addTo(map)
}

initializeLayers()

// TRACK ACTIVE WMS LAYERS
map.on('overlayadd', (event) => {
  const layerId = event.layer.options.layers
  if (typeof(activeWmsLayers[layerId]) === "boolean") {
    activeWmsLayers[layerId] = true
  }
})

map.on('overlayremove', (event) => {
  const layerId = event.layer.options.layers
  if (typeof(activeWmsLayers[layerId]) === "boolean") {
    activeWmsLayers[layerId] = false
  }
})

// CLICK EVENT FOR QUERYING
map.on('click', function (event) {

  // CLEAR PREVIOUS RESULTS
  document.getElementById('info-content').innerHTML = ""

  Object.entries(activeWmsLayers).forEach(([layerName, isActive]) => {

    if (isActive) {
      const url = buildRequestUrl(event, layerName)
      fetchWmsData(url, layerName)
    }

  })
})


// BUILD REQUEST URL
function buildRequestUrl(e, layerName) {

  const bounds = map.getBounds()
  const bbox = [
    bounds.getWest(),
    bounds.getSouth(),
    bounds.getEast(),
    bounds.getNorth()
  ].join(',')

  const size = map.getSize()

  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetFeatureInfo',
    query_layers: layerName,
    layers: layerName,
    info_format: 'application/json',
    x: Math.floor(e.containerPoint.x),
    y: Math.floor(e.containerPoint.y),
    srs: 'EPSG:4326',
    width: size.x,
    height: size.y,
    bbox: bbox
  })

  return "https://landscape-geoinformatics.ut.ee/geoserver/pa2023/wms?" + params
}


// FETCH DATA AND SHOW RESULT
function fetchWmsData(url, layerName) {

  fetch(url)
    .then(res => res.json())
    .then(data => {

      const content = document.getElementById('info-content')
      content.innerHTML = ""   // ✅ clear previous results

      if (data.features && data.features.length > 0) {

        const props = data.features[0].properties

        let html = `<h4>${layerName}</h4><ul>`

        for (const key in props) {
          html += `<li><strong>${key}:</strong> ${props[key]}</li>`
        }

        html += "</ul>"

        content.innerHTML = html

      } else {
        content.innerHTML = `<em>No results for ${layerName}</em>`
      }

      // ✅ SHOW BOX
      document.getElementById('info-box').style.display = 'block'
    })
}
document.getElementById('info-close').addEventListener('click', () => {
  document.getElementById('info-box').style.display = 'none'
})