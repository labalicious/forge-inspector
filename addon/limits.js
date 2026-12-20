/* global React ReactDOM */
import {sfConn, apiVersion} from "./inspector.js";
import {SfHomeLink} from "./page-header.js";
/* global initButton */

class Model {
  constructor(sfHost) {
    this.reactCallback = null;
    this.sfHost = sfHost;
    this.spinnerCount = 0;
    this.allLimitData = [];
    this.errorMessages = [];
  }

  didUpdate(cb) {
    if (this.reactCallback) {
      this.reactCallback(cb);
    }
  }

  spinFor(actionName, promise, cb) {
    this.spinnerCount++;
    promise
      .then(res => {
        this.spinnerCount--;
        cb(res);
        this.didUpdate();
      })
      .catch(err => {
        console.error(err);
        this.errorMessages.push("Error " + actionName + ": " + err.message);
        this.spinnerCount--;
        this.didUpdate();
      })
      .catch(err => console.log("error handling failed", err));
  }

  title() {
    return "Org Limits";
  }

  setLimitsData(res) {
    let self = this;
    this.allLimitData = [];

    Object.keys(res).forEach((key) => {
      self.allLimitData.push({
        key,
        "label": self.humanizeName(key),
        "description": "...",
        "max": res[key].Max,
        "remaining": res[key].Remaining
      });
    });
  }

  humanizeName(name) {
    return name.replace(/([A-Z])/g, " $1"); //TODO: Improve
  }

  startLoading() {
    let limitsPromise = sfConn.rest("/services/data/v" + apiVersion + "/" + "limits");

    this.spinFor("describing global", limitsPromise, (res) => {
      this.setLimitsData(res);
    });
  }
}


let h = React.createElement;

class LimitData extends React.Component {
  render() {
    return (
      h("figure", {},
        h("div", {className: "gauge"},
          h("div", {className: "meter", ref: "meter"},
            ""
          ),
          h("div", {className: "meter-value-container"},
            h("div", {className: "meter-value"},
              Math.round((1 - this.divide(this.props.remaining, this.props.max)) * 100) + "%")
          )
        ),
        h("figcaption", {}, this.props.label,
          h("div", {}, (this.props.max - this.props.remaining).toLocaleString() + " of " + (this.props.max).toLocaleString() + " consumed",
            h("br", {}), "(" + (this.props.remaining).toLocaleString() + " left)"
          ),
        )
      )
    );
  }
  divide(a, b) {
    return (a / b) ? (a / b) : 0;
  }
  componentDidMount() {
    // Animate gauge to relevant value
    let targetDegree = (this.props.max == 0) ? "180deg" : ((1 - this.divide(this.props.remaining, this.props.max)) * 180) + "deg"; //180deg = 100%, 0deg = 0%
    this.refs.meter.animate([{
      transform: "rotate(0deg)"
    }, {
      transform: "rotate(" + targetDegree + ")"
    }], {
      duration: 1000,
      fill: "both"
    });
  }
}

class App extends React.Component {
  render() {
    let vm = this.props.vm;
    document.title = vm.title();
    return (
      h("div", {},
        h("div", {className: "object-bar"},
          h("div", {id: "spinner", hidden: vm.spinnerCount == 0}),
          h(SfHomeLink, {sfHost: vm.sfHost})
        ),
        h("div", {className: "body"},
          vm.allLimitData.map(limitData =>
            h(LimitData, limitData)
          )
        )
      )
    );
  }
}


{

  let args = new URLSearchParams(location.search.slice(1));
  let sfHost = args.get("host");
  initButton(sfHost, true);
  sfConn.getSession(sfHost).then(() => {

    let root = document.getElementById("root");
    let vm = new Model(sfHost);
    vm.startLoading(args);
    vm.reactCallback = cb => {
      ReactDOM.render(h(App, {
        vm
      }), root, cb);
    };
    ReactDOM.render(h(App, {
      vm
    }), root);

  });

  {
    let isDragging = false;
    document.body.onmousedown = () => {
      isDragging = false;
    };
    document.body.onmousemove = e => {
      if (e.movementX || e.movementY) {
        isDragging = true;
      }
    };
    document.body.onclick = e => {
      if (!e.target.closest("a") && !isDragging) {
        let el = e.target.closest(".quick-select");
        if (el) {
          getSelection().selectAllChildren(el);
        }
      }
    };
  }

}
