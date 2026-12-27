$.ajaxSetup({async: false});

var map, cunli, cunliData = {};

$.get('cunli/2015/07.csv', function (data) {
    var lines = $.csv.toArrays(data);
    lines.slice(1).forEach(function (row) {
        if (row[1]) {
            cunliData[row[1]] = row;
        }
    });
});

function updateRatios(features, rows) {
    features.forEach(function (feature) {
        var row = rows[feature.getProperty('VILLAGE_ID')];
        if (row && Number(row[5]) > 0) {
            feature.setProperty('num', thresholdCount(row) / row[5]);
        }
    });
}

function refreshPopulation() {
    updateRatios(cunli, cunliData);
}

function initialize() {

    /*map setting*/
    $('#map-canvas').height(window.outerHeight / 2.2);

    map = new google.maps.Map(document.getElementById('map-canvas'), {
        zoom: 12,
        center: {lat: 23.00, lng: 120.30}
    });

    $.getJSON('taiwan/cunli.json', function (data) {
        cunli = map.data.addGeoJson(topojson.feature(data, data.objects.cunli));
    });

    refreshPopulation();

    map.data.setStyle(function (feature) {
        color = ColorBar(feature.getProperty('num'));
        return {
            fillColor: color,
            fillOpacity: 0.6,
            strokeColor: 'gray',
            strokeWeight: 1
        }
    });

    map.data.addListener('mouseover', function (event) {
        var Cunli = event.feature.getProperty('C_Name') + event.feature.getProperty('T_Name') + event.feature.getProperty('V_Name');
        var ratio = event.feature.getProperty('num');
        var percent = ratio == null ? '無人口資料' : (ratio * 100).toFixed(2) + ' %';
        map.data.revertStyle();
        map.data.overrideStyle(event.feature, {fillColor: 'white'});
        $('#content').text(Cunli + ' ：' + percent).removeClass('text-muted');
    });

    map.data.addListener('mouseout', function (event) {
        map.data.revertStyle();
        $('#content').html('在地圖上滑動或點選以顯示數據').addClass('text-muted');
    });

    map.data.addListener('click', function (event) {
        var Cunli = event.feature.getProperty('VILLAGE_ID');
        var CunliTitle = event.feature.getProperty('C_Name') + event.feature.getProperty('T_Name') + event.feature.getProperty('V_Name');
        selectedAgeRow = function () { return cunliData[Cunli]; };
        var profile = '<table class="table table-bordered">';
        profile += '<tr><td colspan="2" align="center"><h3>' + CunliTitle + '</h3></td></tr>';
        if(cunliData[Cunli]) {
            profile += '<tr><th>年月</th><td>' + cunliData[Cunli][0] + '</td></tr>';
            profile += '<tr><th>戶數</th><td>' + cunliData[Cunli][4] + '</td></tr>';
            profile += '<tr><th>人口數</th><td>' + cunliData[Cunli][5] + '</td></tr>';
            profile += '<tr><th>男性</th><td>' + cunliData[Cunli][6] + '</td></tr>';
            profile += '<tr><th>女性</th><td>' + cunliData[Cunli][7] + '</td></tr>';
            profile += '<tr><th>< 15</th><td>' + cunliData[Cunli][8] + '</td></tr>';
            profile += '<tr><th>15 - 65</th><td>' + cunliData[Cunli][9] + '</td></tr>';
            profile += '<tr><th>&gt; 65</th><td>' + cunliData[Cunli][10] + '</td></tr>';
            profile += '<tr id="ageSummary">' + ageSummary(cunliData[Cunli]) + '</tr>';
        }
        profile += '</table>';
        $('#cunliProfile').html(profile);
    });
}

google.maps.event.addDomListener(window, 'load', initialize);