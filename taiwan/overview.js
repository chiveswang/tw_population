// Group by administrative codes, since district names need not be unique.
function overviewLevel(zoom) {
    return zoom < 9 ? 'county' : zoom < 12 ? 'town' : 'village';
}

// In cunli.json exterior rings run clockwise. After merging, this version
// of TopoJSON can put a collapsed ring first or join separate exteriors (澎湖).
function mergeBoundaries(topology, group) {
    var coordinates = [];
    topojson.merge(topology, group).coordinates.forEach(function (rings) {
        var outer = [];
        var holes = [];
        rings.forEach(function (ring) {
            var area = 0;
            for (var i = 1; i < ring.length; i++) {
                var a = ring[i - 1], b = ring[i];
                area += (b[0] - a[0]) * (b[1] + a[1]);
            }
            if (area > 0) {
                outer.push(ring);
            } else if (area < 0) {
                holes.push(ring);
            }
        });
        // Components with holes in this snapshot have a single exterior.
        outer.forEach(function (ring) { coordinates.push([ring].concat(holes)); });
    });
    return {type: 'MultiPolygon', coordinates: coordinates};
}

function buildOverview(topology, level) {
    var byTown = level === 'town';
    var groups = {};
    var townToGroup = {};
    topology.objects.cunli.geometries.forEach(function (geometry) {
        var p = geometry.properties;
        var id = byTown ? p.TOWN_ID : p.COUNTY_ID;
        townToGroup[p.TOWN_ID] = id;
        if (!groups[id]) {
            groups[id] = {properties: p, parts: []};
        }
        // topojson.merge ignores GeometryCollections (e.g. offshore islands).
        var parts = geometry.type === 'GeometryCollection' ? geometry.geometries : [geometry];
        parts.forEach(function (part) { groups[id].parts.push(part); });
    });

    var features = Object.keys(groups).map(function (id) {
        var group = groups[id];
        var p = group.properties;
        return {
            type: 'Feature',
            geometry: mergeBoundaries(topology, group.parts),
            properties: {
                VILLAGE_ID: id, C_Name: p.C_Name,
                T_Name: byTown ? p.T_Name : '', V_Name: ''
            }
        };
    });
    return {features: features, townToGroup: townToGroup};
}

function sumProfiles(villages, townToGroup) {
    // Some villages have a census record but no individual polygon. Include
    // them by using the town prefix of every CSV key, not just mapped keys.
    var totals = {};
    Object.keys(villages).forEach(function (key) {
        var id = townToGroup[key.split('-')[0]];
        if (!id) {
            return;
        }
        var row = villages[key];
        if (!totals[id]) {
            totals[id] = [row[0], id, '', ''];
        }
        for (var i = 4; i < row.length; i++) {
            totals[id][i] = (totals[id][i] || 0) + Number(row[i]);
        }
    });
    return totals;
}

function setupOverview(topology) {
    var labels = {county: '縣市', town: '鄉鎮市區', village: '村里'};
    var active = 'village';
    var layers = {village: map.data};
    function switchLevel() {
        var level = overviewLevel(map.getZoom());
        $('#title').text('2015 年 7 月 · ' + labels[level] + '統計');
        if (level === active) {
            return;
        }
        // Dissolve internal borders once per level, only when needed.
        if (!layers[level]) {
            var overview = buildOverview(topology, level);
            var layer = new google.maps.Data();
            overview.polygons = layer.addGeoJson({type: 'FeatureCollection', features: overview.features});
            overview.rows = sumProfiles(cunliData, overview.townToGroup);
            updateRatios(overview.polygons, overview.rows);
            bindPopulationLayer(layer, overview.rows);
            layers[level] = layer;
            overviews.push({townToGroup: overview.townToGroup, rows: overview.rows, polygons: overview.polygons});
        }
        layers[active].revertStyle();
        layers[active].setMap(null);
        layers[level].setMap(map);
        active = level;
        $('#content').text('在地圖上滑動或點選以顯示數據').addClass('text-muted');
        $('#cunliProfile').empty();
        $('#populationPyramid').hide();
    }
    map.addListener('zoom_changed', switchLevel);
    switchLevel();
}
